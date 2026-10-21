import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAdminReferrals } from '../../api';
import type { AdminReferral } from '../../types';
import {
  AdminSidePanel,
  DataCard,
  DataCardHeader,
  DataPagination,
  DateInputField,
  MetricCard,
  MetricsGridFive,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import type { StandardTableSort } from '../../components/data-page-primitives';
import { InputControl } from '../../components/form-controls';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
} from '../../utils/formatters';
import {
  EcorideCloseIcon,
  EcorideSearchIcon,
} from '@/icons-barrel';
import {
  PANEL_BOTTOM_STYLE,
  // SUBTITLE_STYLE_3,
} from '../../components/shared-classes-2';

const statusOptions = [
  { value: 'all', label: 'All statuses' },
  { value: 'completed', label: 'Credited' },
  { value: 'pending', label: 'Pending' },
  { value: 'expired', label: 'Expired' },
];
const PAGE_SIZE = 25;
const referralStatus = (value: string) => ({
  label:
    statusOptions.find((option) => option.value === value)
      ?.label ?? value,
  className:
    value === 'completed'
      ? 'badge-green'
      : value === 'pending'
        ? 'badge-yellow'
        : value === 'expired'
          ? 'badge-red'
          : 'badge-gray',
});

export default function ReferralsPage() {
  const panelTitleId = useId();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<StandardTableSort>({
    key: 'created_at',
    direction: 'descending',
  });
  const [selected, setSelected] =
    useState<AdminReferral | null>(null);
  const statusMenu = useDropdownMenu();
  const rangeError =
    from && to && from > to
      ? 'The start date must be on or before the end date.'
      : null;
  const fromUtc = from
    ? new Date(`${from}T00:00:00`).toISOString()
    : undefined;
  const toDate = to ? new Date(`${to}T00:00:00`) : null;
  if (toDate) toDate.setDate(toDate.getDate() + 1);
  const toUtc = toDate?.toISOString();
  const query = useQuery({
    queryKey: [
      'adminReferrals',
      search,
      status,
      fromUtc,
      toUtc,
      page,
      sort,
    ],
    queryFn: ({ signal }) =>
      getAdminReferrals(
        {
          search,
          status,
          fromUtc,
          toUtc,
          page,
          pageSize: PAGE_SIZE,
          sortBy: sort.key,
          sortOrder:
            sort.direction === 'ascending' ? 'asc' : 'desc',
        },
        signal,
      ),
    enabled: !rangeError,
    refetchInterval: adminPollingTiers.standard,
  });
  const items =
    rangeError || query.isError
      ? []
      : (query.data?.items ?? []);
  const summary =
    !rangeError && !query.isError
      ? query.data?.summary
      : undefined;
  const total = query.data?.totalCount ?? 0;
  const totalPages = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE),
  );
  const metric = (value?: number) =>
    value == null ? '—' : value.toLocaleString();
  const resetFilters = () => {
    setSearch('');
    setStatus('all');
    setFrom('');
    setTo('');
    setPage(1);
  };
  const person = (
    name: string,
    handle?: string | null,
    phone?: string | null,
  ) => (
    <div>
      <div className="font-medium text-foreground">
        {name || '—'}
      </div>
      <div className="text-xs text-muted-foreground">
        {handle || phone || '—'}
      </div>
    </div>
  );
  const badge = (item: AdminReferral) => {
    const status = referralStatus(item.status);
    return (
      <span className={`badge ${status.className}`}>
        {status.label}
      </span>
    );
  };
  const openOnKey = (
    event: React.KeyboardEvent<HTMLElement>,
    item: AdminReferral,
  ) => {
    if (
      event.target === event.currentTarget &&
      ['Enter', ' '].includes(event.key)
    ) {
      event.preventDefault();
      setSelected(item);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title="Referrals"
        subtitle="Track referral codes, invited riders and credited referral rewards."
      />
      <MetricsGridFive>
        <MetricCard
          label="Total Referrals"
          value={metric(summary?.totalReferrals)}
          note="all time across all codes"
        />
        <MetricCard
          label="Credited Referrals"
          value={metric(summary?.completedReferrals)}
          note="rewards issued to both users"
        />
        <MetricCard
          label="Pending Referrals"
          value={metric(summary?.pendingReferrals)}
          note="awaiting reward completion"
        />
        <MetricCard
          label="Expired Referrals"
          value={metric(summary?.expiredReferrals)}
          note="closed without completion"
        />
        <MetricCard
          label="Rewards Credited"
          value={
            summary
              ? formatMoney(summary.rewardsCreditedMwk)
              : '—'
          }
          note="all time for referrers and riders"
        />
      </MetricsGridFive>
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_220px_176px_176px] lg:items-end">
              <div className="relative w-full">
                <InputControl
                  className="input-corporate rounded-full"
                  style={{ paddingLeft: '2.6rem' }}
                  placeholder="Search by code, name, phone or wallet handle..."
                  aria-label="Search referrals"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              <SelectorMenu
                menuRef={statusMenu.menuRef}
                isOpen={statusMenu.isOpen}
                ariaLabel="Referral status"
                selectedLabel={
                  statusOptions.find(
                    (option) => option.value === status,
                  )?.label ?? 'All statuses'
                }
                options={statusOptions}
                onToggle={statusMenu.toggleMenu}
                wrapperClassName="w-full"
                onSelect={(value) => {
                  setStatus(value);
                  setPage(1);
                  statusMenu.closeMenu();
                }}
              />
              <DateInputField
                id="referrals-from-date"
                label="From"
                value={from}
                onChange={(value) => {
                  setFrom(value);
                  setPage(1);
                }}
                inputClassName="input-corporate"
              />
              <DateInputField
                id="referrals-to-date"
                label="To"
                value={to}
                onChange={(value) => {
                  setTo(value);
                  setPage(1);
                }}
                inputClassName="input-corporate"
              />
            </div>
            {rangeError && (
              <p
                className="text-xs text-red-600"
                role="alert"
              >
                {rangeError}
              </p>
            )}
            <div>
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            </div>
          </div>
        </DataCardHeader>
        {query.isPending && !rangeError ? (
          <p className="p-8 text-center text-xs text-muted-foreground">
            Loading referrals...
          </p>
        ) : query.isError ? (
          <p
            className="p-8 text-center text-xs text-red-600"
            role="alert"
          >
            Unable to load referrals.{' '}
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => void query.refetch()}
            >
              Retry
            </button>
          </p>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-xs text-muted-foreground">
            No referrals found matching filters.
          </p>
        ) : (
          <ResponsiveDataSurface
            mobile={items.map((item) => (
              <div
                key={item.id}
                className="admin-mobile-data-card cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`View referral ${item.code} for ${item.referredName}`}
                onClick={() => setSelected(item)}
                onKeyDown={(event) =>
                  openOnKey(event, item)
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {person(
                      item.referredName,
                      item.referredWalletHandle,
                      item.referredPhone,
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      Referred by {item.referrerName}
                    </p>
                  </div>
                  {badge(item)}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {[
                    ['Referral Code', item.code],
                    [
                      'Referred At',
                      formatDate(item.createdAt),
                    ],
                    [
                      'Referrer Reward',
                      formatMoney(item.referrerReward),
                    ],
                    [
                      'Rider Reward',
                      formatMoney(item.referredReward),
                    ],
                    [
                      'Credited At',
                      item.completedAt
                        ? formatDate(item.completedAt)
                        : '—',
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="admin-mobile-stat-label">
                        {label}
                      </p>
                      <p className="admin-mobile-stat-value">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-end border-t border-gray-700 pt-3">
                  <RowActionsMenu
                    items={[
                      {
                        label: 'View details',
                        onSelect: () => setSelected(item),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-referrals-list">
                <StandardTable
                  className="w-full min-w-[1700px] table-fixed text-sm"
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
                        sortKey="referrer"
                        className="w-[220px]"
                      >
                        Referrer
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referred"
                        className="w-[220px]"
                      >
                        Referred Rider
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="code"
                        className="w-[140px]"
                      >
                        Referral Code
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="status"
                        className="w-[140px]"
                      >
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referrer_reward"
                        className="w-[150px]"
                      >
                        Referrer Reward
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referred_reward"
                        className="w-[150px]"
                      >
                        Rider Reward
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="created_at"
                        className="w-[240px]"
                      >
                        Referred At
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="completed_at"
                        className="w-[240px]"
                      >
                        Credited At
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortable={false}
                        className={TABLE_STYLE_ROW_ACTIONS}
                      >
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className="cursor-pointer hover:bg-gray-50"
                        role="button"
                        tabIndex={0}
                        aria-label={`View referral ${item.code} for ${item.referredName}`}
                        onClick={() => setSelected(item)}
                        onKeyDown={(event) =>
                          openOnKey(event, item)
                        }
                      >
                        <td className="px-4 py-2">
                          {person(
                            item.referrerName,
                            item.referrerWalletHandle,
                            item.referrerPhone,
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {person(
                            item.referredName,
                            item.referredWalletHandle,
                            item.referredPhone,
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <code className="px-2 py-0.5 bg-muted rounded text-xs font-mono text-foreground">
                            {item.code}
                          </code>
                        </td>
                        <td className="px-4 py-2">
                          {badge(item)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs">
                          {formatMoney(item.referrerReward)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs">
                          {formatMoney(item.referredReward)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground">
                          {item.completedAt
                            ? formatDate(item.completedAt)
                            : '—'}
                        </td>
                        <td className="sticky-actions-cell px-4 py-2 text-right">
                          <RowActionsMenu
                            items={[
                              {
                                label: 'View details',
                                onSelect: () =>
                                  setSelected(item),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
        {!rangeError &&
          !query.isError &&
          !query.isPending && (
            <DataPagination
              page={page}
              totalPages={totalPages}
              canPrev={page > 1}
              canNext={page < totalPages}
              onPrev={() => setPage((value) => value - 1)}
              onNext={() => setPage((value) => value + 1)}
              summary={`${total.toLocaleString()} matching referrals · Page ${page} of ${totalPages}`}
            />
          )}
      </DataCard>
      {selected && (
        <AdminSidePanel
          labelledBy={panelTitleId}
          onClose={() => setSelected(null)}
          size="md"
        >
          <div className="relative w-full overflow-y-auto bg-card p-4 min-h-full">
            {/* <div className="border-b border-border mb-4"> */}
              <PageHeader
                title="Referral Details"
                subtitle={
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-muted-foreground">
                      View referral details
                    </p>
                    {/* {editing === 'new' && draftStatus && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {draftStatus}
                      </span>
                    )} */}
                  </div>
                }
                right={
                  <button
                    type="button"
                    className="btn-secondary-round transition"
                    aria-label="Close"
                    onClick={() => setSelected(null)}
                  >
                    <EcorideCloseIcon sx={{ fontSize: 20 }} />
                  </button>
                }
              />

              {/* <h3
                id={panelTitleId}
                className={SUBTITLE_STYLE_3}
              >
                Referral Details
              </h3>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                aria-label="Close"
                onClick={() => setSelected(null)}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button> */}
            {/* </div> */}
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-border mt-4 mb-4 -mx-4 px-4 pt-4">
              {[
                ['Referral Code', selected.code],
                [
                  'Code Status',
                  selected.codeIsActive
                    ? 'Active'
                    : 'Inactive',
                ],
                [
                  'Status',
                  referralStatus(selected.status).label,
                ],
                [
                  'Referred At',
                  formatDate(selected.createdAt),
                ],
                [
                  'Credited At',
                  selected.completedAt
                    ? formatDate(selected.completedAt)
                    : '—',
                ],
                [
                  'Rewards Credited',
                  formatMoney(
                    selected.status === 'completed'
                      ? selected.referrerReward +
                          selected.referredReward
                      : 0,
                  ),
                ],
                ['Referrer', selected.referrerName],
                [
                  'Referrer Phone',
                  selected.referrerPhone ?? '—',
                ],
                [
                  'Referrer Wallet',
                  selected.referrerWalletHandle ?? '—',
                ],
                [
                  'Referrer Reward',
                  formatMoney(selected.referrerReward),
                ],
                ['Referred Rider', selected.referredName],
                [
                  'Rider Phone',
                  selected.referredPhone ?? '—',
                ],
                [
                  'Rider Wallet',
                  selected.referredWalletHandle ?? '—',
                ],
                [
                  'Rider Reward',
                  formatMoney(selected.referredReward),
                ],
                ['Referral ID', selected.id],
                [
                  'Referral Code ID',
                  selected.referralCodeId,
                ],
                [
                  'Referrer User ID',
                  selected.referrerUserId,
                ],
                [
                  'Referred User ID',
                  selected.referredUserId,
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground mb-1">
                    {label}
                  </dt>
                  <dd className="text-sm text-foreground break-words">
                    {value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}
    </div>
  );
}
