import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAdminActions, type AdminActionLogEntry } from '../api';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { useQueryErrorNotice } from '../hooks/use-query-error-notice';
import { ActionSnackbar, type ActionSnackbarMessage } from './action-snackbar';
import { AdminUserDetailsDialog } from './admin-user-details-dialog';
import { FieldHelpButton } from './field-help-button';
import { ResponsiveDataSurface } from './responsive-data-surface';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type StandardTableSort,
} from './data-page-primitives';

const auditLink =
  'font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';

function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined;
  return Object.entries(value).find(
    ([name]) => name.toLowerCase() === key.toLowerCase(),
  )?.[1];
}
function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}
function count(entry: AdminActionLogEntry): number | undefined {
  if (entry.awardCount != null) return entry.awardCount;
  const recipients = field(entry.changes, 'recipientIds');
  return Array.isArray(recipients)
    ? recipients.length
    : (number(field(entry.changes, 'allocatedAwards')) ??
        number(field(entry.changes, 'addedAwards')) ??
        number(field(entry.changes, 'recipientCount')));
}
function promotionChanges(entry: AdminActionLogEntry): string {
  const labels: Record<string, string> = {
    title: 'Title',
    description: 'Description',
    discountValue: 'Discount value',
    maxDiscount: 'Maximum discount',
    minRideFare: 'Minimum ride fare',
    maxUsesPerUser: 'Maximum uses per rider overall',
    maxUsesPerUserPerCadence: 'Uses per rider each recurrence',
    cadenceType: 'Recurring cadence',
    startsOnDayPeriod: 'Recurrence start day',
    endsOnDayPeriod: 'Recurrence end day',
    totalMaxUses: 'Redemption limit',
    startsAt: 'Starts at',
    expiresAt: 'Expires at',
    isActive: 'Active',
    eligibleRideTypes: 'Ride types',
    eligiblePaymentMethods: 'Payment methods',
    minCompletedRidesForPush: 'Completed rides for push',
    applicableTiers: 'Tiers',
    eligibleDaysMask: 'Eligible days',
    isReferralPromo: 'Referral promotion',
    icon: 'Icon',
  };
  const display = (value: unknown, key: string) =>
    value == null
      ? key === 'maxUsesPerUser' || key === 'maxUsesPerUserPerCadence'
        ? 'Unlimited'
        : 'Not set'
      : typeof value === 'boolean'
        ? value
          ? 'Yes'
          : 'No'
        : typeof value === 'string' || typeof value === 'number'
          ? key.endsWith('At') && typeof value === 'string'
            ? formatDate(value)
            : String(value)
          : 'Changed';
  if (!entry.beforeState) return '';
  return Object.entries(labels)
    .flatMap(([key, label]) => {
      const after = field(entry.changes, key);
      const before = field(entry.beforeState, key);
      return after !== undefined && before !== after
        ? [`${label}: ${display(before, key)} → ${display(after, key)}`]
        : [];
    })
    .join('; ');
}
function description(entry: AdminActionLogEntry, reward: boolean): string {
  if (!reward) {
    const uses = number(field(entry.changes, 'usageCount'));
    return (
      entry.comment ??
      (uses === undefined
        ? 'Promotion terms or status changed.'
        : `${uses} redemptions at this action.`)
    );
  }
  const reclaimed = number(field(entry.changes, 'reclaimedAwards'));
  const amount =
    entry.amount ?? number(field(entry.changes, 'reclaimedAmount'));
  const allocated = number(field(entry.changes, 'allocatedAmount'));
  const details = [
    entry.comment,
    reclaimed === undefined ? undefined : `${reclaimed} awards reclaimed`,
    amount == null
      ? undefined
      : `${formatMoney(amount)} ${entry.entityType === 'WalletDeallocation' && entry.action !== 'wallet_credit_deallocated' && entry.action !== 'allocation_revocation_completed' ? 'reviewed for removal' : 'reclaimed'}`,
    allocated === undefined ? undefined : `${formatMoney(allocated)} assigned`,
  ].filter(Boolean);
  return (
    details.join(' · ') ||
    (entry.action.endsWith('_reviewed') ? 'Review only; no credit moved.' : '—')
  );
}

/** Reuses the platform actions log, scoped before pagination by the API. */
export function CampaignAuditLog({
  entityId,
  reward = false,
  allocationIds = [],
  revokedIds = [],
  onAllocation,
}: {
  entityId: string;
  reward?: boolean;
  allocationIds?: string[];
  revokedIds?: string[];
  onAllocation?: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<StandardTableSort>({
    key: 'actedAt',
    direction: 'descending',
  });
  const [adminId, setAdminId] = useState<string>();
  const [notice, setNotice] = useState<ActionSnackbarMessage | null>(null);
  const notify = useCallback(
    (message: ActionSnackbarMessage | null) => setNotice(message),
    [],
  );
  const query = useQuery({
    queryKey: ['adminActions', 'campaign', entityId, reward, page, sort],
    queryFn: ({ signal }) =>
      getAdminActions(
        {
          entityId,
          entityType: reward ? 'SpecialRewardCampaign' : 'Promotion',
          includeRelated: reward,
          page,
          pageSize: 20,
          sort: sort.key === 'action' ? 'action' : 'actedAt',
          direction: sort.direction === 'ascending' ? 'asc' : 'desc',
        },
        signal,
      ),
    refetchInterval: 10000,
  });
  useQueryErrorNotice(
    query.error,
    'Could not load audit log',
    () => 'Refresh the audit log and try again.',
    notify,
  );
  // Older APIs ignore entityId. Refuse unscoped results instead of showing another campaign's history.
  const rows = (query.data?.items ?? []).filter(
    (entry) =>
      entry.entityId === entityId ||
      (reward &&
        (allocationIds.includes(entry.entityId) ||
          entry.allocationIds?.some((id) => allocationIds.includes(id)))),
  );
  const totalPages = Math.max(1, Math.ceil((query.data?.totalCount ?? 0) / 20));
  const linksFor = (entry: AdminActionLogEntry) => {
    const payloadId =
      field(entry.changes, 'batchId') ?? field(entry.changes, 'drawBatchId');
    return [
      ...new Set([
        ...(allocationIds.includes(entry.entityId) ? [entry.entityId] : []),
        ...(typeof payloadId === 'string' && allocationIds.includes(payloadId)
          ? [payloadId]
          : []),
        ...(entry.allocationIds ?? []).filter((id) =>
          allocationIds.includes(id),
        ),
      ]),
    ];
  };
  const allocationButton = (id: string) => (
    <button
      key={id}
      type="button"
      className={auditLink}
      disabled={revokedIds.includes(id)}
      onClick={() => onAllocation?.(id)}
    >
      Allocation {allocationIds.indexOf(id) + 1}
      {revokedIds.includes(id) ? ' · Revoked' : ''}
    </button>
  );
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <h4 className="text-sm font-medium text-foreground max-sm:text-xs">
          {reward ? 'Allocation audit log' : 'Promotion audit log'}
        </h4>
        <FieldHelpButton
          title="Audit history"
          description="Actions show the administrator and time recorded when they happened. Review and verification entries do not mean credit has moved. Older changes may have no audit record. Regular administrators can see only their own recorded actions."
        />
      </div>
      <ResponsiveDataSurface
        mobile={
          query.isPending ? (
            <p className="admin-text-caption py-4">Loading audit log…</p>
          ) : query.isError ? (
            <div className="py-4">
              <button
                className="btn-secondary"
                type="button"
                onClick={() => void query.refetch()}
              >
                Retry audit log
              </button>
            </div>
          ) : rows.length === 0 ? (
            <p className="admin-text-caption py-4">
              No recorded actions available.
            </p>
          ) : (
            rows.map((entry) => {
              const links = linksFor(entry);
              return (
                <div
                  key={entry.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="admin-text-body min-w-0 font-medium">
                      {formatStatus(entry.action)}
                    </p>
                    <p className="admin-mobile-stat-value shrink-0 font-mono">
                      {formatDate(entry.actedAt)}
                    </p>
                  </div>
                  <p className="admin-text-caption">
                    {entry.actorId ? (
                      <button
                        type="button"
                        className={auditLink}
                        onClick={() => setAdminId(entry.actorId!)}
                      >
                        {entry.actorName || 'Administrator'}
                      </button>
                    ) : (
                      'Not recorded'
                    )}
                  </p>
                  {reward && (links.length > 0 || count(entry) != null) ? (
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Allocation</p>
                        <div className="flex flex-col items-start gap-1 admin-mobile-stat-value">
                          {links.length ? links.map(allocationButton) : '—'}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Awards</p>
                        <p className="admin-mobile-stat-value">
                          {count(entry) ?? '—'}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <div className="admin-text-caption mt-2 flex items-start gap-1 break-words">
                    {description(entry, reward)}
                    {!reward && promotionChanges(entry) && (
                      <FieldHelpButton
                        title="Promotion changes"
                        description={promotionChanges(entry)}
                      />
                    )}
                  </div>
                </div>
              );
            })
          )
        }
        desktop={
          <TableSurface>
            <StandardTable
              className="w-full min-w-[980px] text-xs"
              sortMode="server"
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                setPage(1);
              }}
            >
              <StandardTableHead>
                <tr>
                  <StandardHeadCell
                    className="text-left"
                    sortKey="actedAt"
                  >
                    Time
                  </StandardHeadCell>
                  <StandardHeadCell
                    className="text-left"
                    sortKey="action"
                  >
                    Action
                  </StandardHeadCell>
                  <StandardHeadCell className="text-left">
                    Administrator
                  </StandardHeadCell>
                  {reward && (
                    <>
                      <StandardHeadCell className="text-left">
                        Allocation
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Awards
                      </StandardHeadCell>
                    </>
                  )}
                  <StandardHeadCell className="text-left">
                    Details
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {query.isPending ? (
                  <tr>
                    <td
                      colSpan={reward ? 6 : 4}
                      className="p-4 text-muted-foreground"
                    >
                      Loading audit log…
                    </td>
                  </tr>
                ) : query.isError ? (
                  <tr>
                    <td
                      colSpan={reward ? 6 : 4}
                      className="p-4"
                    >
                      <button
                        className="btn-secondary"
                        type="button"
                        onClick={() => void query.refetch()}
                      >
                        Retry audit log
                      </button>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={reward ? 6 : 4}
                      className="p-4 text-muted-foreground"
                    >
                      No recorded actions available.
                    </td>
                  </tr>
                ) : (
                  rows.map((entry) => {
                    const links = linksFor(entry);
                    return (
                      <tr key={entry.id}>
                        <td
                          className="px-4 py-2 font-mono text-muted-foreground"
                          data-sort-type="date"
                          data-sort-value={entry.actedAt}
                        >
                          {formatDate(entry.actedAt)}
                        </td>
                        <td className="px-4 py-2">
                          {formatStatus(entry.action)}
                        </td>
                        <td className="px-4 py-2">
                          {entry.actorId ? (
                            <button
                              type="button"
                              className={auditLink}
                              onClick={() => setAdminId(entry.actorId!)}
                            >
                              {entry.actorName || 'Administrator'}
                            </button>
                          ) : (
                            'Not recorded'
                          )}
                        </td>
                        {reward && (
                          <>
                            <td className="px-4 py-2">
                              <div className="flex flex-col items-start gap-1">
                                {links.length
                                  ? links.map(allocationButton)
                                  : '—'}
                              </div>
                            </td>
                            <td className="px-4 py-2">{count(entry) ?? '—'}</td>
                          </>
                        )}
                        <td className="px-4 py-2 text-muted-foreground">
                          <div className="flex items-center gap-1">
                            {description(entry, reward)}
                            {!reward && promotionChanges(entry) && (
                              <FieldHelpButton
                                title="Promotion changes"
                                description={promotionChanges(entry)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      {query.data && (
        <DataPagination
          page={page}
          totalPages={totalPages}
          canPrev={page > 1}
          canNext={page < totalPages}
          onPrev={() => setPage((value) => value - 1)}
          onNext={() => setPage((value) => value + 1)}
        />
      )}
      {adminId && (
        <AdminUserDetailsDialog
          userId={adminId}
          onClose={() => setAdminId(undefined)}
        />
      )}
      {notice && (
        <ActionSnackbar
          {...notice}
          onDismiss={() => setNotice(null)}
        />
      )}
    </div>
  );
}
