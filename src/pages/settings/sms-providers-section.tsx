import { useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSmsProviders, saveSmsCountryRoute } from '../../api';
import {
  BorderedPageSection,
  DataSelector,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { AdminSidePanel } from '../../components/admin-side-panel';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
} from '../../components/form-controls';
import { PANEL_BOTTOM_STYLE } from '../../components/shared-classes-2';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  AFRICAS_TALKING,
  changeRoute,
  describeRoute,
  describeSaveProblem,
  describeSmsState,
  isConfirmed,
  outcomeOfSave,
  routeOf,
  routeQuestion,
  SMS_CODES_TEXT,
  SMS_PROVIDER_NAMES,
  SMS_STATE_TEXT,
  smsRouteKey,
  type SmsCountry,
  type SmsFirstProvider,
  type SmsProviderId,
  type SmsSaveProblem,
} from '../../utils/sms-providers';

const fallbackName = (fallback: SmsProviderId | null) =>
  SMS_PROVIDER_NAMES[fallback ?? 'none'];

/** The System Configs "SMS Providers" tab. */
export function SmsProvidersSection({
  onOpenChangelog,
}: {
  onOpenChangelog: (key: string, title: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: adminQueryKeys.configs.smsProviders,
    queryFn: ({ signal }) => getSmsProviders(signal),
    refetchOnMount: 'always',
  });

  if (!data) {
    return isError ? (
      <DataState
        kind="error"
        message="Could not load the SMS providers."
        onRetry={() => void refetch()}
      />
    ) : (
      <DataState
        kind="loading"
        label="Loading SMS providers"
      />
    );
  }

  const { canEdit, countries, providers } = data;
  const country = countries.find(({ code }) => code === editing);
  const hasActions = canEdit || countries.some(({ isDefault }) => !isDefault);

  const codes = ({ codesNow }: SmsCountry) => (
    <StatusPill tone={SMS_CODES_TEXT[codesNow].tone}>
      {SMS_CODES_TEXT[codesNow].label}
    </StatusPill>
  );
  const confirmation = (row: SmsCountry) => (
    <StatusPill tone={isConfirmed(row) ? 'success' : 'neutral'}>
      {isConfirmed(row) ? 'Confirmed' : 'Not confirmed'}
    </StatusPill>
  );
  const actions = (row: SmsCountry) => (
    <div className="flex flex-wrap gap-2">
      {canEdit && (
        <button
          type="button"
          className="btn-outline"
          aria-label={`Edit ${row.name}`}
          onClick={() => {
            setSaved(null);
            setEditing(row.code);
          }}
        >
          Edit
        </button>
      )}
      {!row.isDefault && (
        <button
          type="button"
          className="btn-outline"
          aria-label={`Changelog of ${row.name}`}
          onClick={() =>
            onOpenChangelog(
              smsRouteKey(row.code),
              `Sign-Up Codes for ${row.name}`,
            )
          }
        >
          Changelog
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <BorderedPageSection title="SMS Providers">
        <p className="mt-0 text-xs text-muted-foreground">
          Which provider sends our sign-up codes to which country.{' '}
          {AFRICAS_TALKING} comes first, and Twilio is the fallback. A country
          stays on Twilio until {AFRICAS_TALKING} has confirmed it for our
          account.
          {canEdit ? null : ' Super admin only: read-only for your account.'}
        </p>
      </BorderedPageSection>
      {isError && (
        <InlineNotice
          tone="warning"
          action={
            isFetching
              ? undefined
              : { label: 'Try again', onClick: () => void refetch() }
          }
        >
          Could not load the SMS providers again, so this can be out of date.
        </InlineNotice>
      )}
      {saved && <InlineNotice tone="success">{saved}</InlineNotice>}
      {describeSmsState(data).map(({ tone, text }) => (
        <InlineNotice
          key={tone}
          tone={tone}
        >
          {text}
        </InlineNotice>
      ))}
      <MetricsGrid extraClass="mb-3">
        {providers.map(({ id, state, firstProviderFor }) => (
          <MetricCard
            key={id}
            label={SMS_PROVIDER_NAMES[id]}
            value={
              <StatusPill tone={SMS_STATE_TEXT[state].tone}>
                {SMS_STATE_TEXT[state].label}
              </StatusPill>
            }
            note={`First provider for ${firstProviderFor} of ${countries.length} countries`}
          />
        ))}
      </MetricsGrid>
      <BorderedPageSection title="When a Code Cannot Be Sent">
        <ul className="mt-0 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
          <li>
            The first provider refuses or does not answer: the fallback sends a
            new code. The older code stops working.
          </li>
          <li>A code is only late: we do not use the fallback.</li>
          <li>
            Twilio says that the number is not valid, that it got too many
            codes, or that it looks like fraud: we do not use the fallback.
          </li>
          <li>
            Both fail, or there is no fallback: the person gets no code and has
            to try again later.
          </li>
        </ul>
      </BorderedPageSection>

      <ResponsiveDataSurface
        className="border-0 bg-transparent shadow-none"
        mobile={countries.map((row) => (
          <div
            key={row.code}
            className="admin-mobile-data-card"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 break-words text-xs font-medium text-foreground">
                {row.name}{' '}
                <span className="font-mono text-muted-foreground">
                  {row.prefix}
                </span>
              </span>
              {codes(row)}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <p className="admin-mobile-stat-label">First provider</p>
                <p className="admin-mobile-stat-value">
                  {SMS_PROVIDER_NAMES[row.firstProvider]}
                </p>
              </div>
              <div className="min-w-0">
                <p className="admin-mobile-stat-label">Fallback</p>
                <p className="admin-mobile-stat-value">
                  {fallbackName(row.fallback)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="admin-mobile-stat-label">{AFRICAS_TALKING}</p>
                <div className="mt-1">{confirmation(row)}</div>
              </div>
              <div className="flex items-end justify-end">{actions(row)}</div>
            </div>
          </div>
        ))}
        desktop={
          <TableSurface id="table-sms-providers">
            <StandardTable className="w-full min-w-[720px] text-sm max-sm:text-xs">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>Country</StandardHeadCell>
                  <StandardHeadCell>Phone Prefix</StandardHeadCell>
                  <StandardHeadCell>First Provider</StandardHeadCell>
                  <StandardHeadCell>Fallback</StandardHeadCell>
                  <StandardHeadCell>{AFRICAS_TALKING}</StandardHeadCell>
                  <StandardHeadCell>Codes Now</StandardHeadCell>
                  {hasActions && (
                    <StandardHeadCell sortable={false}>
                      Actions
                    </StandardHeadCell>
                  )}
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {countries.map((row) => (
                  <tr
                    key={row.code}
                    className="hover:bg-muted/40"
                  >
                    <td className="px-4 py-3 font-medium text-xs text-foreground">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {row.prefix}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {SMS_PROVIDER_NAMES[row.firstProvider]}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {fallbackName(row.fallback)}
                    </td>
                    <td className="px-4 py-3">{confirmation(row)}</td>
                    <td className="px-4 py-3">{codes(row)}</td>
                    {hasActions && (
                      <td className="px-4 py-3">{actions(row)}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      {canEdit && country && (
        <CountryPanel
          key={country.code}
          country={country}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setSaved(
              `Saved. The new route for ${country.name} counts from the next code.`,
            );
          }}
        />
      )}
    </div>
  );
}

function CountryPanel({
  country,
  onClose,
  onSaved,
}: {
  country: SmsCountry;
  onClose: () => void;
  onSaved: () => void;
}) {
  const titleId = useId();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  // The route from when the panel opened. A refresh behind the panel must not
  // give us a newer revision, or we would overwrite what somebody else saved.
  const [start, setStart] = useState(country);
  const [form, setForm] = useState(() => routeOf(country));
  const [problem, setProblem] = useState<SmsSaveProblem | null>(null);
  const saving = useRef(false);
  const queryKey = adminQueryKeys.configs.smsProviders;

  const save = useMutation({
    mutationFn: () => saveSmsCountryRoute(start.code, form),
    onSuccess: async (next) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, next);
      onSaved();
    },
    onError: async (error) => {
      const why = describeSaveProblem(error);
      if (why.kind !== 'changed' && why.kind !== 'lost') {
        setProblem(why);
        return;
      }
      const lost = why.kind === 'lost';
      const fresh = await queryClient
        .fetchQuery({
          queryKey,
          queryFn: ({ signal }) => getSmsProviders(signal),
          staleTime: 0,
          retry: false,
        })
        .then(({ countries }) =>
          countries.find(({ code }) => code === start.code),
        )
        .catch(() => undefined);
      if (!fresh) {
        setProblem({
          kind: 'other',
          text: lost
            ? 'We do not know if the route is saved. Your choices are still here, so you can try again.'
            : `${start.name} has changed since you opened it, and we could not load the new route. Close this and try again.`,
        });
        return;
      }
      const outcome = outcomeOfSave(form, start, fresh);
      if (outcome === 'saved') {
        onSaved();
        return;
      }
      if (lost && outcome === 'not_saved') {
        setProblem({ ...why, kind: 'other' });
        return;
      }
      setStart(fresh);
      setForm(routeOf(fresh));
      setProblem({
        kind: 'changed',
        text: `Someone else changed ${start.name} in the meantime${lost ? '' : ', so we did not save your route'}. You see the new route now. Please check it before you change it.`,
      });
    },
  });
  const locked = save.isPending;
  const ready = isConfirmed(form);
  const update = (change: Parameters<typeof changeRoute>[1]) => {
    setProblem(null);
    setForm((current) => changeRoute(current, change));
  };
  const submit = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      const question = routeQuestion(start, form);
      if (question) {
        const { text, ...labels } = question;
        if ((await dialog.confirm(text, labels)) !== true) return;
      }
      setProblem(null);
      await save.mutateAsync().catch(() => undefined);
    } finally {
      saving.current = false;
    }
  };
  const notice = (kind: SmsSaveProblem['kind']) =>
    problem?.kind === kind ? (
      <InlineNotice
        tone={kind === 'changed' ? 'warning' : 'error'}
        className="mt-2"
      >
        {problem.text}
      </InlineNotice>
    ) : null;

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={() => {
        if (!locked) onClose();
      }}
      size="md"
    >
      <div className="relative flex w-full flex-col bg-card text-left min-h-full">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="flex flex-1 flex-col"
        >
          <fieldset
            disabled={locked}
            className="min-w-0 bg-card p-4 sm:p-4"
          >
            <h3
              id={titleId}
              className="mb-4 text-base font-medium text-foreground"
            >
              Sign-Up Codes for {start.name} ({start.prefix})
            </h3>
            {problem?.kind === 'changed' && (
              <div className="mb-4">{notice('changed')}</div>
            )}
            <div className="mb-4 border-t border-border pt-4 px-gutter -mx-gutter">
              <span className={`mb-2 ${FORM_LABEL_CLASS}`}>
                Before We Use {AFRICAS_TALKING}
              </span>
              <div className="space-y-2">
                <CheckboxField
                  label={`${AFRICAS_TALKING} has confirmed ${start.name} for our account`}
                  checked={form.africasTalkingConfirmed}
                  onChange={(africasTalkingConfirmed) =>
                    update({ africasTalkingConfirmed })
                  }
                />
                <CheckboxField
                  label={`A real code from ${AFRICAS_TALKING} reached a number in ${start.name}`}
                  checked={form.testCodeArrived}
                  onChange={(testCodeArrived) => update({ testCodeArrived })}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {ready
                  ? `Both are done, so you can choose ${AFRICAS_TALKING}.`
                  : `Until both are done, ${AFRICAS_TALKING} sends no codes to ${start.name}.`}
              </p>
              {notice('boxes')}
            </div>
            <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className={`mb-2 ${FORM_LABEL_CLASS}`}>
                  First Provider
                </span>
                <DataSelector
                  ariaLabel="First provider"
                  value={form.firstProvider}
                  disabled={locked}
                  onChange={(value) =>
                    update({ firstProvider: value as SmsFirstProvider })
                  }
                  options={[
                    {
                      value: 'africas_talking',
                      label: AFRICAS_TALKING,
                      disabled: !ready,
                    },
                    { value: 'twilio', label: 'Twilio' },
                    // Without codes nearly everybody in Malawi would be locked out.
                    ...(start.code === 'MW'
                      ? []
                      : [{ value: 'none', label: 'None: send no codes' }]),
                  ]}
                />
              </div>
              <div>
                <span className={`mb-2 ${FORM_LABEL_CLASS}`}>Fallback</span>
                <DataSelector
                  ariaLabel="Fallback"
                  value={form.fallback ?? 'none'}
                  disabled={locked || form.firstProvider === 'none'}
                  onChange={(value) =>
                    update({
                      fallback:
                        value === 'none' ? null : (value as SmsProviderId),
                    })
                  }
                  options={[
                    ...(form.firstProvider === 'africas_talking'
                      ? [{ value: 'twilio', label: 'Twilio' }]
                      : [
                          {
                            value: 'africas_talking',
                            label: AFRICAS_TALKING,
                            disabled: !ready,
                          },
                        ]),
                    { value: 'none', label: 'None' },
                  ]}
                />
                {notice('fallback')}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {describeRoute(start.name, form)}
            </p>
            {start.updatedAt && (
              <p className="mt-2 text-xs text-muted-foreground">
                Last changed {formatDate(start.updatedAt)}
              </p>
            )}
            {notice('other')}
          </fieldset>
          <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0`}>
            <button
              type="submit"
              disabled={locked}
              className="btn-green"
            >
              {locked ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={onClose}
              className="btn-outline"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AdminSidePanel>
  );
}
