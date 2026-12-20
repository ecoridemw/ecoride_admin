import { filterCombinations, unionPage } from '../utils/filter-union';
import { ActionSnackbar, type ActionSnackbarMessage } from './action-snackbar';
import { useQueryErrorNotice } from '../hooks/use-query-error-notice';
import { SelectorMenu } from './selector-menu';
import { InputControl } from './form-controls';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { getSpecialRewardRecipients } from '../api';
import type {
  SpecialRewardCampaign,
  WalletAllocationRecipient,
} from '../types';
import { AdminSidePanel } from './admin-side-panel';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { RowActionsMenu } from './row-actions-menu';
import { StatusPill } from './status-pill';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import { WalletDeallocationPanel } from './wallet-deallocation-panel';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import { RiderDetailsDialog } from './rider-details-dialog';
import {
  // EcorideCloseIcon,
  EcorideSearchIcon,
} from '@/icons-barrel';
import {
  LINK_STYLE_1,
  SUBTITLE_STYLE_3,
  SUBTITLE_STYLE_2,
  // PANEL_BOTTOM_STYLE
} from './shared-classes-2';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';

const recipientLoadError = () =>
  'Could not load reward recipients. Please try again.';

const creditOptions = [
  { value: 'all', label: 'All credit statuses' },
  ...[
    'credited',
    'pending',
    'uncommitted',
    'revoked',
    'awaiting_claim',
    'ineligible',
    'expired',
    'duplicate',
    'failed',
  ].map((value) => ({ value, label: formatStatus(value) })),
];
const allocationOptions = [
  { value: 'current', label: 'Original & reallocated' },
  { value: 'all', label: 'All allocation history' },
  { value: 'original', label: 'Original' },
  { value: 'reallocated', label: 'Reallocated' },
  { value: 'deallocated', label: 'Deallocated' },
  { value: 'revoked', label: 'Revoked' },
];

export function RewardRecipientsPanel({
  campaign,
  onClose,
}: {
  campaign: SpecialRewardCampaign;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const canIssue = hasAdminTier(user, 'super_admin');
  const [revocation, setRevocation] = useState<{
    allocationId: string;
    recipientIds: string[];
  }>();
  const sequence = useRef(0);
  const [notice, setNotice] = useState<
    (ActionSnackbarMessage & { id: number }) | null
  >(null);
  const notify = useCallback(
    (message: ActionSnackbarMessage | null) =>
      setNotice(message ? { ...message, id: ++sequence.current } : null),
    [],
  );
  const dismissNotice = useCallback(() => setNotice(null), []);
  const [creditStatus, setCreditStatus] = useState(['credited']);
  const [search, setSearch] = useState('');
  const [allocationStatus, setAllocationStatus] = useState(['current']);
  const creditMenu = useDropdownMenu();
  const allocationMenu = useDropdownMenu();
  const [page, setPage] = useState(1);
  const [batchId, setBatchId] = useState<string>();
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>();
  const [riderId, setRiderId] = useState<string>();
  const [inspectedWallet, setInspectedWallet] =
    useState<WalletAllocationRecipient>();
  const [deallocation, setDeallocation] = useState<{
    userId: string;
    recipientId: string;
  }>();
  const recipients = useQuery({
    queryKey: [
      'adminWallets',
      'rewardRecipients',
      campaign.id,
      page,
      creditStatus,
      allocationStatus,
      search,
    ],
    queryFn: ({ signal }) =>
      unionPage({
        filters: filterCombinations({ creditStatus, allocationStatus }),
        page,
        pageSize: 20,
        signal,
        overlapping: allocationStatus.length > 1,
        fetchPage: (filter, page) =>
          getSpecialRewardRecipients(campaign.id, page, signal, {
            creditStatus: filter.creditStatus ?? 'all',
            allocationStatus: filter.allocationStatus ?? 'all',
            search: search.trim() || undefined,
          }),
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (row) => row.recipient.id,
        compare: (a, b) =>
          a.recipient.name.localeCompare(b.recipient.name) ||
          a.recipient.id.localeCompare(b.recipient.id),
        merge: (first, items, totalCount) => ({
          ...first,
          items,
          totalCount,
          page,
        }),
      }),
    refetchInterval: 5000,
  });
  useQueryErrorNotice(
    recipients.error,
    'Could not load reward recipients',
    recipientLoadError,
    notify,
  );
  const count = recipients.data?.totalCount ?? 0;
  const recipientActions = (
    batchId: string,
    item: WalletAllocationRecipient,
  ) => [
    ...(canIssue
      ? [
          {
            label: 'Approve',
            disabled:
              item.approvalStatus === 'revoked' ||
              !['pending', 'awaiting_claim'].includes(item.status),
            onSelect: () => {
              setSelectedRecipientId(item.id);
              setBatchId(batchId);
            },
          },
          {
            label: 'Revoke',
            disabled:
              item.approvalStatus === 'revoked' || item.status === 'revoked',
            onSelect: () =>
              setRevocation({
                allocationId: batchId,
                recipientIds: [item.id],
              }),
          },
        ]
      : []),
    {
      label: 'Review allocation',
      disabled: item.status === 'revoked' || item.approvalStatus === 'revoked',
      onSelect: () => {
        setSelectedRecipientId(item.id);
        setBatchId(batchId);
      },
    },
    {
      label: 'View Wallet',
      onSelect: () => setInspectedWallet(item),
    },
    ...(item.status === 'credited'
      ? [
          {
            label: 'Inspect / deallocate unused credit',
            onSelect: () =>
              setDeallocation({
                userId: item.userId,
                recipientId: item.id,
              }),
          },
        ]
      : []),
  ];
  return (
    <>
      <AdminSidePanel
        labelledBy="reward-recipients-title"
        onClose={onClose}
        size="xl"
      >
        <header className="flex items-center justify-between gap-2 px-4 py-4 mb-4 border-b border-border">
          <div className="min-w-0">
            <h3
              id="reward-recipients-title"
              className={SUBTITLE_STYLE_2}
            >
              Reward recipients
            </h3>
            <p className="mt-0.5 break-words text-xs text-muted-foreground">
              {campaign.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary shrink-0"
            aria-label="Close reward recipients panel"
          >
            Close
          </button>
        </header>
        <div className="space-y-2 px-4 pb-4">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <SelectorMenu
              menuRef={creditMenu.menuRef}
              isOpen={creditMenu.isOpen}
              ariaLabel="Filter by credit status"
              multiple
              selectedValue={creditStatus}
              options={creditOptions}
              onToggle={creditMenu.toggleMenu}
              onSelect={(value) => {
                setCreditStatus(value);
                setPage(1);
              }}
              wrapperClassName="w-full"
            />
            <SelectorMenu
              menuRef={allocationMenu.menuRef}
              isOpen={allocationMenu.isOpen}
              ariaLabel="Filter by allocation history"
              multiple
              selectedValue={allocationStatus}
              options={allocationOptions}
              onToggle={allocationMenu.toggleMenu}
              onSelect={(value) => {
                setAllocationStatus(value);
                setPage(1);
              }}
              wrapperClassName="w-full"
            />
            <div className="relative col-span-2">
              <InputControl
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                onClear={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="Search reward recipients"
                placeholder="Search wallet handle or rider name"
                className="input w-full !pl-10"
              />
              <EcorideSearchIcon
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                sx={{ fontSize: 18 }}
              />
            </div>
          </div>
          {recipients.isPending ? (
            <p role="status">Loading reward recipients…</p>
          ) : recipients.isError ? (
            <div className="py-2">
              <button
                type="button"
                className="btn-secondary mt-2"
                onClick={() => void recipients.refetch()}
              >
                Retry
              </button>
            </div>
          ) : (
            recipients.data && (
              <>
                <p className={`${SUBTITLE_STYLE_3} pt-2`}>
                  Rider Allocation Table
                </p>
                <p className="text-xs text-muted-foreground">
                  <strong>{count.toLocaleString()}</strong> matching award
                  entries across this reward’s allocations. Push accepted means
                  queued for delivery; it does not confirm display on a handset.
                </p>
                {count === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No recipients match these filters.
                  </p>
                ) : (
                  <>
                    <ResponsiveDataSurface
                      className="border-0 bg-transparent shadow-none"
                      mobile={recipients.data.items.map(
                        ({
                          batchId,
                          recipient: item,
                          creditStatus,
                          isReallocated,
                          isDeallocated,
                        }) => (
                          <div
                            key={item.id}
                            className="admin-mobile-data-card"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  className={`admin-touch-target inline-flex items-center break-words text-left ${LINK_STYLE_1}`}
                                  onClick={() => setRiderId(item.userId)}
                                  aria-label={`View ${item.name}`}
                                >
                                  {item.name}
                                </button>
                                <div>
                                  <button
                                    type="button"
                                    className={`admin-touch-target inline-flex items-center break-all text-left font-mono ${LINK_STYLE_1}`}
                                    aria-label={`Audit wallet ${item.walletHandle ?? item.name}`}
                                    onClick={() => setInspectedWallet(item)}
                                  >
                                    {item.walletHandle
                                      ? `@${item.walletHandle}`
                                      : 'View wallet'}
                                  </button>
                                </div>
                              </div>
                              <RowActionsMenu
                                items={recipientActions(batchId, item)}
                              />
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Amount
                                </p>
                                <p
                                  className="admin-mobile-stat-value font-medium"
                                  title={
                                    item.ledgerId
                                      ? `Ledger ${item.ledgerId}`
                                      : undefined
                                  }
                                >
                                  {formatMoney(item.amount)}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">Push</p>
                                <StatusPill status={item.pushStatus} />
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Credit
                                </p>
                                <div className="flex flex-wrap items-center gap-1">
                                  <StatusPill
                                    status={creditStatus ?? item.status}
                                    tone={
                                      item.status === 'credited'
                                        ? 'success'
                                        : undefined
                                    }
                                  />
                                  {item.approvalStatus === 'revoked' &&
                                    item.status !== 'revoked' && (
                                      <StatusPill
                                        status="revoked"
                                        tone="warning"
                                      />
                                    )}
                                  {item.status === 'credited' &&
                                    !isReallocated &&
                                    !isDeallocated &&
                                    item.approvalStatus !== 'revoked' && (
                                      <StatusPill status="original" />
                                    )}
                                  {isReallocated && (
                                    <StatusPill
                                      status="reallocated"
                                      tone="info"
                                    />
                                  )}
                                  {isDeallocated && (
                                    <StatusPill
                                      status="deallocated"
                                      tone="warning"
                                    />
                                  )}
                                </div>
                                {item.failureCode && (
                                  <p className="admin-mobile-stat-label">
                                    {formatStatus(item.failureCode)}
                                  </p>
                                )}
                                {item.claimExpiresAt && (
                                  <p className="admin-mobile-stat-label">
                                    Claim by {formatDate(item.claimExpiresAt)}
                                  </p>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Contact
                                </p>
                                {item.contactStatus ? (
                                  <>
                                    <StatusPill status={item.contactStatus} />
                                    <span className="ml-1 text-xs text-foreground">
                                      {formatStatus(
                                        item.contactChannel?.toLocaleUpperCase() ??
                                          'NOT SELECTED',
                                        'Not selected',
                                      )}
                                    </span>
                                  </>
                                ) : (
                                  <p className="admin-mobile-stat-value">—</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ),
                      )}
                      desktop={
                        <TableSurface id="table-allocation-recipients">
                          <StandardTable>
                            <StandardTableHead>
                              <tr>
                                <StandardHeadCell className="w-[148px]">
                                  Rider
                                </StandardHeadCell>
                                <StandardHeadCell>Wallet</StandardHeadCell>
                                <StandardHeadCell>Amount</StandardHeadCell>
                                <StandardHeadCell>Credit</StandardHeadCell>
                                <StandardHeadCell>Push</StandardHeadCell>
                                <StandardHeadCell>Contact</StandardHeadCell>
                                <StandardHeadCell className="sticky-actions-head text-right">
                                  Actions
                                </StandardHeadCell>
                              </tr>
                            </StandardTableHead>
                            <tbody className="divide-y divide-border">
                              {recipients.data.items.map(
                                ({
                                  batchId,
                                  recipient: item,
                                  creditStatus,
                                  isReallocated,
                                  isDeallocated,
                                }) => (
                                  <tr
                                    key={item.id}
                                    className="hover:bg-muted/40"
                                  >
                                    <td className="px-4 py-2 text-xs font-medium text-foreground">
                                      <button
                                        type="button"
                                        className={`text-left ${LINK_STYLE_1}`}
                                        onClick={() => setRiderId(item.userId)}
                                        aria-label={`View ${item.name}`}
                                      >
                                        {item.name}
                                      </button>
                                    </td>
                                    <td className="px-4 py-2 whitespace-nowrap">
                                      <button
                                        type="button"
                                        className={`font-mono ${LINK_STYLE_1}`}
                                        aria-label={`Audit wallet ${item.walletHandle ?? item.name}`}
                                        onClick={() => setInspectedWallet(item)}
                                      >
                                        {item.walletHandle
                                          ? `@${item.walletHandle}`
                                          : 'View wallet'}
                                      </button>
                                    </td>
                                    <td
                                      className="px-4 py-2 whitespace-nowrap text-xs"
                                      title={
                                        item.ledgerId
                                          ? `Ledger ${item.ledgerId}`
                                          : undefined
                                      }
                                    >
                                      {formatMoney(item.amount)}
                                    </td>
                                    <td className="px-4 py-2 text-xs">
                                      <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
                                        <StatusPill
                                          status={creditStatus ?? item.status}
                                          tone={
                                            item.status === 'credited'
                                              ? 'success'
                                              : undefined
                                          }
                                        />
                                        {item.approvalStatus === 'revoked' &&
                                          item.status !== 'revoked' && (
                                            <StatusPill
                                              status="revoked"
                                              tone="warning"
                                            />
                                          )}
                                        {item.status === 'credited' &&
                                          !isReallocated &&
                                          !isDeallocated &&
                                          item.approvalStatus !== 'revoked' && (
                                            <StatusPill status="original" />
                                          )}
                                        {isReallocated && (
                                          <StatusPill
                                            status="reallocated"
                                            tone="info"
                                          />
                                        )}
                                        {isDeallocated && (
                                          <StatusPill
                                            status="deallocated"
                                            tone="warning"
                                          />
                                        )}
                                      </div>
                                      {item.failureCode && (
                                        <p className="mt-1 text-muted-foreground">
                                          {formatStatus(item.failureCode)}
                                        </p>
                                      )}
                                      {item.claimExpiresAt && (
                                        <p className="mt-1 text-muted-foreground">
                                          Claim by{' '}
                                          {formatDate(item.claimExpiresAt)}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-4 py-2 text-xs">
                                      <StatusPill status={item.pushStatus} />
                                    </td>
                                    <td className="px-4 py-2 text-xs">
                                      {item.contactStatus ? (
                                        <>
                                          <StatusPill
                                            status={item.contactStatus}
                                          />
                                          <span className="mt-1 ml-1 text-foreground">
                                            {formatStatus(
                                              item.contactChannel?.toLocaleUpperCase() ??
                                                'NOT SELECTED',
                                              'Not selected',
                                            )}
                                          </span>
                                        </>
                                      ) : (
                                        '—'
                                      )}
                                    </td>
                                    <td className="sticky-actions-cell px-4 py-2 text-right text-xs">
                                      <RowActionsMenu
                                        items={recipientActions(batchId, item)}
                                      />
                                    </td>
                                  </tr>
                                ),
                              )}
                            </tbody>
                          </StandardTable>
                        </TableSurface>
                      }
                    />
                  </>
                )}
                <DataPagination
                  page={page}
                  pageSize={20}
                  totalCount={count}
                  totalPages={Math.max(1, Math.ceil(count / 20))}
                  canPrev={page > 1}
                  canNext={page * 20 < count}
                  onPrev={() => setPage(page - 1)}
                  onNext={() => setPage(page + 1)}
                />
              </>
            )
          )}
          {/* <div className={PANEL_BOTTOM_STYLE}>
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
            >
              Close
            </button>
          </div> */}
        </div>
      </AdminSidePanel>
      {notice && (
        <ActionSnackbar
          key={notice.id}
          {...notice}
          onDismiss={dismissNotice}
        />
      )}
      {batchId && (
        <WalletAllocationPanel
          key={batchId}
          initialBatchId={batchId}
          initialSelectedRecipientId={selectedRecipientId}
          onClose={() => {
            setBatchId(undefined);
            void recipients.refetch();
          }}
        />
      )}
      {inspectedWallet && (
        <WalletAuditDrawer
          wallet={inspectedWallet}
          onClose={() => setInspectedWallet(undefined)}
        />
      )}
      {revocation && (
        <WalletDeallocationPanel
          revocation={revocation}
          onClose={() => {
            setRevocation(undefined);
            void recipients.refetch();
          }}
        />
      )}
      {deallocation && (
        <WalletDeallocationPanel
          {...deallocation}
          onClose={() => {
            setDeallocation(undefined);
            void recipients.refetch();
          }}
        />
      )}
      {riderId && (
        <RiderDetailsDialog
          riderId={riderId}
          onClose={() => setRiderId(undefined)}
        />
      )}
    </>
  );
}
