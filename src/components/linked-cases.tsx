import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { transitionCriticalityCase } from '../api';
import {
  getLinkedCases,
  linkCases,
  searchCasesToLink,
  unlinkCase,
} from '../linked-cases-api';
import type { CriticalityCase } from '../types';
import { useAdminDialog } from '../context/admin-dialog-context';
import { getActionError } from '../utils/answer-limit';
import { hasReason } from '../utils/cancelled-request';
import { isConflict } from '../utils/money-request';
import { getUserFacingError } from '../utils/user-facing-error';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import {
  CASE_ACTION_NAMES,
  CASE_TEXTS,
  caseAmountText,
  caseNumbers,
  casesForAction,
  caseStep,
  inCommonText,
  isCaseClosed,
  isChosenCase,
  type CaseAction,
  type CaseOutcome,
  type CaseStep,
  type RelatedCase,
} from '../utils/linked-cases';
import { EcorideCloseIcon, EcorideLinkIcon } from '@/icons-barrel';
import { AdminSidePanel } from './admin-side-panel';
import {
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from './data-page-primitives';
import { DataState } from './data-state';
import { DetailItem } from './detail-item';
import {
  InputControl,
  SearchInputControl,
  TextAreaField,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { LINK_STYLE_1, PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { StatusPill } from './status-pill';

const HEAD = '!px-3 whitespace-nowrap !text-left';
const categoryText = (value: string) => value.split('_').join(' ');

/** Our server checks each case for the action, so the answer belongs to both. */
const useLinkedCases = (id: string, action?: CaseAction) =>
  useQuery({
    queryKey: ['criticality', 'links', id, action ?? null],
    queryFn: ({ signal }) => getLinkedCases(id, action, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });

/** Beside the case number in the list: the case belongs to others. */
export function LinkedCount({ count }: { count?: number }) {
  if (!count) return null;
  const text = `${count} linked ${count === 1 ? 'case' : 'cases'}`;
  return (
    <span
      title={text}
      className="ml-2 inline-flex items-center gap-0.5 align-middle text-xs font-normal text-muted-foreground"
    >
      <EcorideLinkIcon
        aria-hidden="true"
        sx={{ fontSize: 14 }}
      />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}

function CaseName({
  item,
  onOpen,
  hasAmount = false,
  note,
}: {
  item: RelatedCase;
  onOpen?: (id: string) => void;
  hasAmount?: boolean;
  note?: string | null;
}) {
  return (
    <>
      <div className="whitespace-nowrap text-xs font-medium">
        {onOpen ? (
          <button
            type="button"
            className={LINK_STYLE_1}
            onClick={() => onOpen(item.id)}
          >
            CR-{item.caseNumber}
          </button>
        ) : (
          `CR-${item.caseNumber}`
        )}
        <span className="ml-2 uppercase text-red-600">{item.severity}</span>
      </div>
      <div className="text-xs text-muted-foreground first-letter:uppercase">
        {categoryText(item.category)}
      </div>
      {item.samePerson === false && item.userName && (
        <div className="text-xs text-muted-foreground">{item.userName}</div>
      )}
      {hasAmount && item.amountAtRisk != null && (
        <div className="text-xs text-muted-foreground">
          {caseAmountText(item)}
        </div>
      )}
      {note && (
        <p className="mt-1 text-xs text-[color:var(--status-warning-fg)]">
          {note}
        </p>
      )}
    </>
  );
}

/** Linked cases first, then open cases that may belong here. */
export function LinkedCasesSection({
  item,
  onOpen,
}: {
  item: CriticalityCase;
  onOpen: (id: string) => void;
}) {
  const client = useQueryClient();
  const dialog = useAdminDialog();
  const related = useLinkedCases(item.id);
  const [isFinding, setIsFinding] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: ['criticality'] });
  const unlink = useMutation({
    mutationFn: (id: string) => unlinkCase(item.id, id),
    onSettled: refresh,
  });
  const link = useMutation({
    mutationFn: (ids: string[]) => linkCases(item.id, ids),
    onMutate: () => unlink.reset(),
    onSuccess: () => setIsFinding(false),
    onSettled: refresh,
  });
  const linked = related.data?.linked ?? [];
  const suggested = isCaseClosed(item.status)
    ? []
    : (related.data?.suggested ?? []);
  const isBusy = link.isPending || unlink.isPending;
  const askUnlink = async (other: RelatedCase) => {
    if (
      (await dialog.confirm(CASE_TEXTS.unlink(other.caseNumber), {
        title: `Unlink CR-${other.caseNumber}?`,
        confirmLabel: 'Unlink',
      })) === true
    ) {
      link.reset();
      unlink.mutate(other.id);
    }
  };
  const linkError = link.isError
    ? getActionError(link.error, CASE_TEXTS.casesNotLinked)
    : null;
  const button = (other: RelatedCase, isLinked: boolean) => (
    <button
      type="button"
      className="btn-secondary-small"
      aria-label={`${isLinked ? 'Unlink' : 'Link'} CR-${other.caseNumber}`}
      disabled={isBusy}
      onClick={() =>
        isLinked ? void askUnlink(other) : link.mutate([other.id])
      }
    >
      {isLinked ? 'Unlink' : 'Link'}
    </button>
  );
  const groups = [
    { title: null, items: linked, isLinked: true },
    { title: 'Suggested', items: suggested, isLinked: false },
  ].filter((group) => group.items.length);

  return (
    <section
      aria-label="Linked cases"
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="admin-text-section">Linked cases</h3>
        {!isCaseClosed(item.status) && (
          <button
            type="button"
            className="btn-secondary-small"
            onClick={() => {
              link.reset();
              setIsFinding(true);
            }}
          >
            Find a case
          </button>
        )}
      </div>
      {unlink.isError || (linkError && !isFinding) ? (
        <InlineNotice tone="error">
          {linkError ??
            getActionError(unlink.error, CASE_TEXTS.caseNotUnlinked)}
        </InlineNotice>
      ) : null}
      {related.isPending ? (
        <DataState
          kind="loading"
          label="Loading linked cases…"
        />
      ) : !related.data ? (
        <InlineNotice
          tone="error"
          action={{
            label: 'Try again',
            onClick: () => void related.refetch(),
          }}
        >
          {CASE_TEXTS.linksNotLoaded}
        </InlineNotice>
      ) : !groups.length ? (
        <p className="text-xs text-muted-foreground">No linked cases.</p>
      ) : (
        <ResponsiveDataSurface
          mobile={groups.map((group) => (
            <div key={group.title ?? 'linked'}>
              {group.title && (
                <p className="pt-3 text-xs font-medium text-muted-foreground">
                  {group.title}
                </p>
              )}
              <div className="divide-y divide-border">
                {group.items.map((other) => (
                  <div
                    key={other.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CaseName
                          item={other}
                          onOpen={onOpen}
                          note={
                            group.isLinked
                              ? null
                              : CASE_TEXTS.comeAlong(other.linkedCaseCount)
                          }
                        />
                      </div>
                      <StatusPill
                        status={other.status}
                        className="whitespace-nowrap"
                      >
                        {formatStatus(other.status)}
                      </StatusPill>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <div className="flex gap-6">
                        <div>
                          <p className="admin-mobile-stat-label">In common</p>
                          <p className="admin-mobile-stat-value">
                            {inCommonText(other)}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Amount</p>
                          <p className="admin-mobile-stat-value">
                            {caseAmountText(other)}
                          </p>
                        </div>
                      </div>
                      {button(other, group.isLinked)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable
                className="w-full table-fixed text-xs"
                resizable={false}
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell
                      sortable={false}
                      className={HEAD}
                    >
                      Case
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortable={false}
                      className={`w-[6.25rem] ${HEAD}`}
                    >
                      In common
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortable={false}
                      className={`w-[8.625rem] ${HEAD}`}
                    >
                      Status
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortable={false}
                      className="w-[5.5rem]"
                    >
                      <span className="sr-only">Link or unlink</span>
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {groups.map((group) => [
                    group.title ? (
                      <tr
                        key={group.title}
                        className="border-t border-border"
                      >
                        <td
                          colSpan={4}
                          className="px-3 pb-1 pt-3 font-medium text-muted-foreground"
                        >
                          {group.title}
                        </td>
                      </tr>
                    ) : null,
                    ...group.items.map((other) => (
                      <tr
                        key={other.id}
                        className="border-t border-border"
                      >
                        <td className="px-3 py-2">
                          <CaseName
                            item={other}
                            onOpen={onOpen}
                            hasAmount
                            note={
                              group.isLinked
                                ? null
                                : CASE_TEXTS.comeAlong(other.linkedCaseCount)
                            }
                          />
                        </td>
                        <td className="px-3 py-2">{inCommonText(other)}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <StatusPill status={other.status}>
                            {formatStatus(other.status)}
                          </StatusPill>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {button(other, group.isLinked)}
                        </td>
                      </tr>
                    )),
                  ])}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      )}
      {!!related.data?.moreSuggested && !isCaseClosed(item.status) && (
        <p className="text-xs text-muted-foreground">
          {CASE_TEXTS.more(related.data.moreSuggested)}
        </p>
      )}
      {isFinding && (
        <FindCasePanel
          item={item}
          isBusy={link.isPending}
          error={linkError}
          onClose={() => setIsFinding(false)}
          onLink={(ids) => link.mutate(ids)}
        />
      )}
    </section>
  );
}

/** Same shell as RideCashCorrectionDialog: header with Close, content, sticky footer. */
function FlowPanel({
  id,
  title,
  subtitle,
  onClose,
  isBusy = false,
  footer,
  children,
}: {
  id: string;
  title: string;
  subtitle: ReactNode;
  onClose: () => void;
  isBusy?: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <AdminSidePanel
      labelledBy={id}
      onClose={onClose}
      closeDisabled={isBusy}
      size="md"
    >
      <div className="flex min-h-full flex-col space-y-4 px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="relative max-sm:[&_h1+div]:pr-12 max-sm:[&_h1]:pr-12">
          <PageHeader
            title={<span id={id}>{title}</span>}
            subtitle={<p className="text-muted-foreground">{subtitle}</p>}
            right={
              <button
                type="button"
                className="btn-secondary-round transition max-sm:absolute max-sm:right-0 max-sm:top-0"
                aria-label="Close"
                disabled={isBusy}
                onClick={onClose}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            }
          />
        </div>
        {children}
        <div
          className={`${PANEL_BOTTOM_STYLE} !mt-auto flex-wrap sm:!-mx-6 sm:!px-6`}
        >
          {footer}
        </div>
      </div>
    </AdminSidePanel>
  );
}

/** Cases with a tick box. `note` stands under the case it is about. */
function ChoiceTable({
  rows,
}: {
  rows: {
    item: RelatedCase;
    isChosen: boolean;
    isFixed: boolean;
    inCommon: string;
    note?: string | null;
    onToggle?: () => void;
  }[];
}) {
  const box = ({
    item,
    isChosen,
    isFixed,
    onToggle,
  }: (typeof rows)[number]) => (
    <InputControl
      type="checkbox"
      aria-label={`Choose CR-${item.caseNumber}`}
      checked={isChosen}
      disabled={isFixed}
      onChange={() => onToggle?.()}
      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30 disabled:opacity-60"
    />
  );
  return (
    <ResponsiveDataSurface
      mobile={rows.map((row) => (
        <label
          key={row.item.id}
          className="admin-mobile-data-card flex cursor-pointer items-start gap-3"
        >
          <span className="pt-0.5">{box(row)}</span>
          <span className="min-w-0 flex-1">
            <CaseName item={row.item} />
            <span className="mt-1 flex justify-between gap-2 text-xs">
              <span>
                {row.item.inCommon && row.inCommon !== 'This case'
                  ? `Same ${row.item.inCommon}`
                  : row.inCommon}
              </span>
              <span className="tabular-nums">{caseAmountText(row.item)}</span>
            </span>
            {row.note && (
              <span className="mt-1 block text-xs text-[color:var(--status-warning-fg)]">
                {row.note}
              </span>
            )}
          </span>
        </label>
      ))}
      desktop={
        <TableSurface>
          <StandardTable
            className="w-full table-fixed text-xs"
            resizable={false}
          >
            <StandardTableHead>
              <tr>
                <StandardHeadCell
                  sortable={false}
                  className="w-10"
                >
                  <span className="sr-only">Choose</span>
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  className={HEAD}
                >
                  Case
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  className={`w-[6.5rem] ${HEAD}`}
                >
                  In common
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  numeric
                  className="w-[7.25rem] !px-3"
                >
                  Amount
                </StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.item.id}
                  className={`border-t border-border align-top ${row.isFixed ? '' : 'cursor-pointer hover:bg-muted/40'}`}
                  onClick={(event) => {
                    if (
                      !(event.target instanceof HTMLInputElement) &&
                      !row.isFixed
                    )
                      row.onToggle?.();
                  }}
                >
                  <td className="px-3 py-2">{box(row)}</td>
                  <td className="px-3 py-2">
                    <CaseName item={row.item} />
                    {row.note && (
                      <p className="mt-1 text-[color:var(--status-warning-fg)]">
                        {row.note}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {row.inCommon}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 ${TABLE_NUMERIC_CELL}`}
                  >
                    {caseAmountText(row.item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      }
    />
  );
}

function FindCasePanel({
  item,
  isBusy,
  error,
  onClose,
  onLink,
}: {
  item: CriticalityCase;
  isBusy: boolean;
  error: string | null;
  onClose: () => void;
  onLink: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  // A chosen case stays in view while we search for the next one.
  const [chosenCases, setChosenCases] = useState<RelatedCase[]>([]);
  const chosen = chosenCases.map(({ id }) => id);
  const found = useQuery({
    queryKey: ['criticality', 'links', item.id, 'search', query],
    queryFn: ({ signal }) => searchCasesToLink(item.id, query, signal),
    placeholderData: keepPreviousData,
  });
  const rows = [
    ...chosenCases,
    ...(found.data?.items ?? []).filter(({ id }) => !chosen.includes(id)),
  ];
  const toggle = (other: RelatedCase) =>
    setChosenCases((now) =>
      now.some(({ id }) => id === other.id)
        ? now.filter(({ id }) => id !== other.id)
        : [...now, other],
    );
  return (
    <FlowPanel
      id="find-case-title"
      title="Link cases"
      subtitle={`Choose the cases that belong to CR-${item.caseNumber}.`}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!chosen.length || isBusy}
            onClick={() => onLink(chosen)}
          >
            {chosen.length > 1
              ? `Link ${chosen.length} cases`
              : chosen.length
                ? 'Link 1 case'
                : 'Link'}
          </button>
        </>
      }
    >
      <SearchInputControl
        aria-label="Search cases to link"
        placeholder="Search by CR#, name, phone…"
        value={search}
        onValueChange={setSearch}
      />
      {error && <InlineNotice tone="error">{error}</InlineNotice>}
      {rows.length ? (
        <ChoiceTable
          rows={rows.map((other) => ({
            item: other,
            isChosen: chosen.includes(other.id),
            isFixed: isBusy,
            inCommon: other.inCommon ? formatStatus(other.inCommon) : '—',
            note: CASE_TEXTS.comeAlong(other.linkedCaseCount),
            onToggle: () => toggle(other),
          }))}
        />
      ) : found.isError ? (
        <InlineNotice
          tone="error"
          action={{ label: 'Try again', onClick: () => void found.refetch() }}
        >
          {CASE_TEXTS.casesNotLoaded}
        </InlineNotice>
      ) : (
        <DataState
          kind={found.isPending ? 'loading' : 'empty'}
          label="Loading cases…"
          title="No open case found."
        />
      )}
    </FlowPanel>
  );
}

const closingButton = (verb: string, count: number) =>
  count > 1
    ? `${verb} and close ${count} cases`
    : count
      ? `${verb} and close`
      : verb;

const ACTIONS: Record<
  CaseAction,
  {
    isLater: boolean;
    ask: (amount: string, name: string) => string;
    button: (count: number) => string;
    done: string;
    doneText: (amount: string, name: string) => string;
  }
> = {
  credit_topup: {
    isLater: false,
    ask: (amount, name) => `${amount} goes to the wallet of ${name}.`,
    button: (count) => closingButton('Credit', count),
    done: 'Top-up credited',
    doneText: (amount, name) => `${amount} is in the wallet of ${name}.`,
  },
  refund_to_source: {
    isLater: true,
    ask: (amount, name) =>
      `${amount} goes back to the mobile money number of ${name}.`,
    button: () => 'Send refund',
    done: 'Refund completed',
    doneText: (amount, name) =>
      `${amount} is back at the mobile money number of ${name}.`,
  },
  refund_to_wallet: {
    isLater: false,
    ask: (amount, name) => `${amount} goes to the wallet of ${name}.`,
    button: (count) => closingButton('Refund', count),
    done: 'Refund completed',
    doneText: (amount, name) => `${amount} is in the wallet of ${name}.`,
  },
  resolve: {
    isLater: false,
    ask: () => CASE_TEXTS.noMoneyMoves,
    button: (count) => (count > 1 ? `Resolve ${count} cases` : 'Resolve'),
    done: 'Resolved',
    doneText: () => CASE_TEXTS.noMoneyMoved,
  },
};

/** What an action did. `status` is the one of the refund, when there is one. */
export interface CaseActionResult {
  cases: CaseOutcome[];
  amount?: number | null;
  status?: string;
}

/** One flow: what moves, which cases close with it, and then what happened to each. */
export function CaseActionPanel({
  item,
  action,
  title = CASE_ACTION_NAMES[action],
  name = item.userName || 'the rider',
  sent,
  isSending,
  isBlocked = false,
  result,
  notices,
  notify,
  onSend,
  onClose,
  onOpen,
}: {
  item: CriticalityCase;
  action: CaseAction;
  title?: string;
  /** Who gets the money. */
  name?: string;
  /** What an open payment of this browser already said. A repeat says the same, so nobody can change it. */
  sent?: CaseStep;
  isSending: boolean;
  isBlocked?: boolean;
  result?: CaseActionResult;
  /** Errors, and payments whose result we do not know. */
  notices?: ReactNode;
  /** The field “Notify rider by”. Only refunds have it. */
  notify?: ReactNode;
  onSend: (step: CaseStep) => void;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const text = ACTIONS[action];
  const related = useLinkedCases(item.id, action);
  const others = casesForAction(related.data);
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  // The result names every case as it was when we sent the action.
  const sentCases = useRef<RelatedCase[]>([]);
  const own = related.data?.self;
  const self: RelatedCase = {
    ...item,
    inCommon: null,
    canClose: own?.canClose ?? true,
    reason: own?.reason,
    playbookRevision: own?.playbookRevision,
  };
  const isChosen = (other: RelatedCase) => isChosenCase(other, choices, sent);
  const isSelfClosing = self.canClose === true;
  const closing = [
    ...(isSelfClosing ? [self] : []),
    ...others.filter(isChosen),
  ];
  const staying = [
    ...(isSelfClosing ? [] : [self]),
    ...others.filter((other) => !isChosen(other)),
  ];
  const isMoney = action !== 'resolve';
  const money = related.data?.money;
  const amountNow = sent?.expectedAmount ?? money?.amount;
  const destination = sent?.expectedDestination ?? money?.maskedDestination;
  const moneyText = (value: number | null | undefined) =>
    value == null
      ? 'The money'
      : formatMoney(value, money?.currency ?? item.currency);
  // Nobody sends money without seeing how much it is and where it goes.
  const isMoneyKnown =
    !isMoney ||
    (amountNow != null && (action !== 'refund_to_source' || !!destination));

  if (result) {
    const isWaiting = result.cases.some(({ outcome }) => outcome === 'waiting');
    const isDone =
      !result.status || ['completed', 'succeeded'].includes(result.status);
    return (
      <FlowPanel
        id="case-action-title"
        title={
          isDone
            ? text.done
            : result.status === 'failed'
              ? 'Refund failed'
              : 'Refund sent'
        }
        subtitle={
          isWaiting
            ? CASE_TEXTS.waiting
            : isDone
              ? text.doneText(moneyText(result.amount ?? amountNow), name)
              : ''
        }
        onClose={onClose}
        footer={
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
          >
            Done
          </button>
        }
      >
        <ResultTable
          items={result.cases}
          known={[self, ...sentCases.current, ...others]}
          selfId={item.id}
          onOpen={onOpen}
        />
      </FlowPanel>
    );
  }

  // This action cannot run at all, for example while another refund of the payment is open.
  if (isConflict(related.error) && hasReason(related.error))
    return (
      <FlowPanel
        id="case-action-title"
        title={title}
        subtitle=""
        onClose={onClose}
        footer={
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
          >
            Close
          </button>
        }
      >
        {notices}
        <InlineNotice tone="warning">
          {getUserFacingError(related.error, CASE_TEXTS.linksNotLoaded)}
        </InlineNotice>
      </FlowPanel>
    );

  return (
    <FlowPanel
      id="case-action-title"
      title={title}
      subtitle={text.ask(moneyText(amountNow), name)}
      onClose={onClose}
      isBusy={isSending}
      footer={
        <>
          <div
            className="w-full space-y-1 text-xs"
            aria-live="polite"
          >
            {closing.length > 0 && (
              <p>
                <span className="font-medium">
                  {text.isLater
                    ? 'Closes when the payment is confirmed:'
                    : 'Closes now:'}
                </span>{' '}
                {caseNumbers(closing)}
              </p>
            )}
            {staying.length > 0 && (
              <p className="text-muted-foreground">
                <span className="font-medium">Stays open:</span>{' '}
                {caseNumbers(staying)}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={isSending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={
              isSending ||
              isBlocked ||
              !related.data ||
              related.isError ||
              !isMoneyKnown ||
              (!isMoney && !isSelfClosing)
            }
            onClick={() => {
              sentCases.current = others;
              // The case itself is always in the list. Our server leaves it open when it cannot close.
              onSend(
                sent ??
                  caseStep(
                    [self, ...others.filter(isChosen)],
                    isMoney ? money : null,
                  ),
              );
            }}
          >
            {isSending ? 'Sending…' : text.button(closing.length)}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 border-y border-border py-4">
        <DetailItem
          label={isMoney ? 'Amount' : 'Amount at risk'}
          value={
            isMoney
              ? amountNow == null
                ? '—'
                : moneyText(amountNow)
              : caseAmountText(self)
          }
        />
        <DetailItem
          label="Recorded"
          value={formatDate(item.createdAt)}
        />
        {action === 'refund_to_source' && (
          <DetailItem
            label="Goes to"
            value={destination || '—'}
          />
        )}
        <div className="col-span-2">
          <DetailItem
            label="Payment"
            value={item.paymentId}
            mono
          />
        </div>
      </div>
      {notices}
      {related.isError ? (
        <InlineNotice
          tone="error"
          action={{ label: 'Try again', onClick: () => void related.refetch() }}
        >
          {CASE_TEXTS.linksNotLoaded}
        </InlineNotice>
      ) : related.data && !isMoneyKnown ? (
        <InlineNotice tone="warning">
          {own?.reason?.text ?? CASE_TEXTS.amountUnknown}
        </InlineNotice>
      ) : null}
      <div>
        <h3 className="admin-text-section">Cases that close with it</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {CASE_TEXTS.alreadyChosen}
        </p>
      </div>
      {related.isPending ? (
        <DataState
          kind="loading"
          label="Loading linked cases…"
        />
      ) : (
        <ChoiceTable
          rows={[
            {
              item: self,
              isChosen: isSelfClosing,
              isFixed: true,
              inCommon: 'This case',
              note: self.reason?.text,
            },
            ...others.map((other) => ({
              item: other,
              isChosen: isChosen(other),
              isFixed: !!sent || isSending || !other.canClose,
              inCommon: inCommonText(other),
              note: other.canClose ? null : other.reason?.text,
              onToggle: () =>
                setChoices((now) => ({ ...now, [other.id]: !isChosen(other) })),
            })),
          ]}
        />
      )}
      {notify}
    </FlowPanel>
  );
}

const RESULTS = {
  closed: { tone: 'success', label: 'Closed' },
  waiting: { tone: 'info', label: 'Closes when confirmed' },
  open: { tone: 'warning', label: 'Stays open' },
} as const;

function ResultTable({
  items: outcomes,
  known,
  selfId,
  onOpen,
}: {
  items: CaseOutcome[];
  known: RelatedCase[];
  selfId: string;
  onOpen: (id: string) => void;
}) {
  const items = outcomes.map((outcome) => ({
    severity: '',
    category: '',
    currency: '',
    status: '',
    canClose: true,
    inCommon: null,
    ...known.find(({ id }) => id === outcome.id),
    ...outcome,
  }));
  type CaseResult = RelatedCase & CaseOutcome;
  const name = (item: CaseResult) => (
    <>
      <CaseName
        item={item}
        onOpen={item.outcome === 'open' ? onOpen : undefined}
      />
      {item.outcome === 'open' && item.reason && (
        <p className="mt-1 text-xs text-[color:var(--status-warning-fg)]">
          {item.reason.text}
        </p>
      )}
    </>
  );
  const pill = (item: CaseResult) => (
    <StatusPill
      tone={RESULTS[item.outcome].tone}
      className="whitespace-nowrap"
    >
      {RESULTS[item.outcome].label}
    </StatusPill>
  );
  return (
    <ResponsiveDataSurface
      mobile={items.map((item) => (
        <div
          key={item.id}
          className="admin-mobile-data-card flex items-start justify-between gap-3"
        >
          <div className="min-w-0">{name(item)}</div>
          {pill(item)}
        </div>
      ))}
      desktop={
        <TableSurface>
          <StandardTable
            className="w-full table-fixed text-xs"
            resizable={false}
          >
            <StandardTableHead>
              <tr>
                <StandardHeadCell
                  sortable={false}
                  className={HEAD}
                >
                  Case
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  className={`w-[6.5rem] ${HEAD}`}
                >
                  In common
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  className={`w-[11.875rem] ${HEAD}`}
                >
                  Result
                </StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="border-t border-border align-top"
                >
                  <td className="px-3 py-2">{name(item)}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {item.id === selfId ? 'This case' : inCommonText(item)}
                  </td>
                  <td className="px-3 py-2">{pill(item)}</td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      }
    />
  );
}

/** Which action in which case closed this one, or will close it. */
export function CaseClosingNotice({
  item,
  onOpen,
}: {
  item: CriticalityCase;
  onOpen: (id: string) => void;
}) {
  const isClosed = isCaseClosed(item.status);
  const closing = isClosed ? item.closedWith : item.waitsFor;
  if (!closing) return null;
  const { caseId, caseNumber, action, by, at } = closing;
  return (
    <InlineNotice
      tone={isClosed ? 'success' : 'info'}
      icon
      title={
        <>
          {isClosed ? 'Closed' : 'Closes'} with “
          {CASE_ACTION_NAMES[action] ?? formatStatus(action)}”
          {caseId === item.id ? null : (
            <>
              {' '}
              in{' '}
              <button
                type="button"
                className={LINK_STYLE_1}
                onClick={() => onOpen(caseId)}
              >
                CR-{caseNumber}
              </button>
            </>
          )}
          {isClosed ? null : ' when the payment is confirmed'}
        </>
      }
    >
      {by ? `${by}, ` : ''}
      {formatDate(at)}
    </InlineNotice>
  );
}

export function ReopenCasePanel({
  item,
  onClose,
}: {
  item: CriticalityCase;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const reopen = useMutation({
    mutationFn: () =>
      transitionCriticalityCase(item.id, 'reopened', reason.trim()),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['criticality'] });
      onClose();
    },
  });
  return (
    <FlowPanel
      id="reopen-case-title"
      title={`Reopen CR-${item.caseNumber}`}
      subtitle={CASE_TEXTS.reopen}
      onClose={onClose}
      isBusy={reopen.isPending}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            disabled={reopen.isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={reopen.isPending || reason.trim().length < 3}
            onClick={() => reopen.mutate()}
          >
            Reopen case
          </button>
        </>
      }
    >
      <TextAreaField
        label="Reason for reopening (required)"
        rows={4}
        value={reason}
        onChange={setReason}
        maxLength={2000}
        disabled={reopen.isPending}
      />
      {reopen.isError && (
        <InlineNotice tone="error">
          {getActionError(reopen.error, CASE_TEXTS.caseNotReopened)}
        </InlineNotice>
      )}
    </FlowPanel>
  );
}
