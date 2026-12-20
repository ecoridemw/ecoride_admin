import { ContactPhone } from '../../components/active-contact-details';
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAdminReferrals } from '../../api';
import type { AdminReferral } from '../../types';
import {
  AdminSidePanel,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  DateInputField,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SearchInputControl,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import type { StandardTableSort } from '../../components/data-page-primitives';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { filterCombinations, unionPage } from '../../utils/filter-union';
import { adminPollingTiers } from '../../utils/admin-query';
import { formatDate, formatMoney } from '../../utils/formatters';
import { EcorideCloseIcon } from '@/icons-barrel';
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
const referralStatusLabel = (value: string) =>
  statusOptions.find((option) => option.value === value)?.label ?? value;

function compareReferrals(a: AdminReferral, b: AdminReferral, key: string) {
  switch (key) {
    case 'referrer':
      return a.referrerName.localeCompare(b.referrerName);
    case 'referred':
      return a.referredName.localeCompare(b.referredName);
    case 'status':
      return a.status.localeCompare(b.status);
    case 'code':
      return a.code.localeCompare(b.code);
    case 'referrer_reward':
      return a.referrerReward - b.referrerReward;
    case 'referred_reward':
      return a.referredReward - b.referredReward;
    case 'completed_at':
      if (!a.completedAt || !b.completedAt) {
        return Number(!a.completedAt) - Number(!b.completedAt);
      }
      return Date.parse(a.completedAt) - Date.parse(b.completedAt);
    default:
      return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  }
}

export default function ReferralsPage() {
  const panelTitleId = useId();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<StandardTableSort>({
    key: 'created_at',
    direction: 'descending',
  });
  const [selected, setSelected] = useState<AdminReferral | null>(null);
  const statusMenu = useDropdownMenu();
  const rangeError =
    from && to && from > to
      ? 'The start date must be on or before the end date.'
      : null;
  const fromUtc = from ? new Date(`${from}T00:00:00`).toISOString() : undefined;
  const toDate = to ? new Date(`${to}T00:00:00`) : null;
  if (toDate) toDate.setDate(toDate.getDate() + 1);
  const toUtc = toDate?.toISOString();
  const query = useQuery({
    queryKey: ['adminReferrals', search, status, fromUtc, toUtc, page, sort],
    queryFn: ({ signal }) =>
      unionPage({
        filters: filterCombinations({ status }),
        page,
        pageSize: PAGE_SIZE,
        signal,
        fetchPage: (filter, page, pageSize) =>
          getAdminReferrals(
            {
              search,
              ...filter,
              fromUtc,
              toUtc,
              page,
              pageSize,
              sortBy: sort.key,
              sortOrder: sort.direction === 'ascending' ? 'asc' : 'desc',
            },
            signal,
          ),
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (row) => row.id,
        compare: (a, b) => {
          const order = compareReferrals(a, b, sort.key);
          return (sort.direction === 'ascending' ? order : -order) || a.id.localeCompare(b.id);
        },
        // The API returns the same global summary for each status.
        merge: (first, items, totalCount) => ({ ...first, items, totalCount, page }),
      }),
    enabled: !rangeError,
    refetchInterval: adminPollingTiers.standard,
  });
  const items = rangeError || query.isError ? [] : (query.data?.items ?? []);
  const summary =
    !rangeError && !query.isError ? query.data?.summary : undefined;
  const total = query.data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const metric = (value?: number) =>
    value == null ? '—' : value.toLocaleString();
  const resetFilters = () => {
    setSearch('');
    setStatus([]);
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
      <div className="font-medium text-foreground max-sm:text-xs">
        {name || '—'}
      </div>
      <div className="text-xs text-muted-foreground">
        {handle || <ContactPhone phone={phone} fallbackText="—" />}
      </div>
    </div>
  );
  const badge = (item: AdminReferral) => {
    return (
      <StatusPill status={item.status}>
        {referralStatusLabel(item.status)}
      </StatusPill>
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
      <MetricsGrid gridSize={5}>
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
          value={summary ? formatMoney(summary.rewardsCreditedMwk) : '—'}
          note="all time for referrers and riders"
        />
      </MetricsGrid>
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-2 max-sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_220px_176px_176px] lg:items-end">
              <SearchInputControl
                wrapperClassName="max-sm:col-span-2"
                placeholder="Search by code, name, phone or wallet handle..."
                aria-label="Search referrals"
                value={search}
                onValueChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
              />
              <SelectorMenu
                menuRef={statusMenu.menuRef}
                isOpen={statusMenu.isOpen}
                ariaLabel="Referral status"
                multiple
                selectedValue={status}
                options={statusOptions}
                onToggle={statusMenu.toggleMenu}
                wrapperClassName="w-full max-sm:col-span-2"
                onSelect={(value) => {
                  setStatus(value);
                  setPage(1);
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
            {rangeError && <InlineNotice tone="error">{rangeError}</InlineNotice>}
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
          <DataState
            kind="loading"
            label="Loading referrals"
          />
        ) : query.isError ? (
          <DataState
            kind="error"
            message="Unable to load referrals."
            onRetry={() => void query.refetch()}
          />
        ) : items.length === 0 ? (
          <DataState
            kind="empty"
            title="No referrals found matching filters."
          />
        ) : (
          <ResponsiveDataSurface
            mobile={items.map((item) => (
              <div
                key={item.id}
                className="admin-mobile-data-card cursor-pointer"
                role="group"
                tabIndex={0}
                aria-label={`View referral ${item.code} for ${item.referredName}`}
                onClick={() => setSelected(item)}
                onKeyDown={(event) => openOnKey(event, item)}
              >
                <div className="flex items-start justify-between gap-2">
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
                  <div
                    className="flex shrink-0 items-center gap-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {badge(item)}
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
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[
                    ['Referral Code', item.code],
                    ['Referred At', formatDate(item.createdAt)],
                    ['Referrer Reward', formatMoney(item.referrerReward)],
                    ['Rider Reward', formatMoney(item.referredReward)],
                    [
                      'Credited At',
                      item.completedAt ? formatDate(item.completedAt) : '—',
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="admin-mobile-stat-label">{label}</p>
                      <p className="admin-mobile-stat-value">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-referrals-list">
                <StandardTable
                  className="w-full min-w-[1100px] table-fixed text-sm"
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
                        className="w-[160px]"
                      >
                        Referrer
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referred"
                        className="w-[160px]"
                      >
                        Referred Rider
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="code"
                        className="w-[115px]"
                      >
                        Referral Code
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="status"
                        className="w-[95px]"
                      >
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referrer_reward"
                        numeric
                        className="w-[110px]"
                      >
                        Referrer Reward
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="referred_reward"
                        numeric
                        className="w-[110px]"
                      >
                        Rider Reward
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="created_at"
                        className="w-[168px]"
                      >
                        Referred At
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="completed_at"
                        className="w-[168px]"
                      >
                        Credited At
                      </StandardHeadCell>
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className="cursor-pointer hover:bg-muted/40"
                        tabIndex={0}
                        aria-label={`View referral ${item.code} for ${item.referredName}`}
                        onClick={() => setSelected(item)}
                        onKeyDown={(event) => openOnKey(event, item)}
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
                        <td className="px-4 py-2">{badge(item)}</td>
                        <td
                          className={`px-4 py-2 whitespace-nowrap text-xs ${TABLE_NUMERIC_CELL}`}
                        >
                          {formatMoney(item.referrerReward)}
                        </td>
                        <td
                          className={`px-4 py-2 whitespace-nowrap text-xs ${TABLE_NUMERIC_CELL}`}
                        >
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
                        <StandardActionsCell>
                          <RowActionsMenu
                            items={[
                              {
                                label: 'View details',
                                onSelect: () => setSelected(item),
                              },
                            ]}
                          />
                        </StandardActionsCell>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
        {!rangeError && !query.isError && !query.isPending && (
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
          <div className="relative flex w-full flex-col bg-card px-4 pt-4 min-h-full">
            {/* <div className="border-b border-border mb-4"> */}
            <div className="relative max-sm:[&_h1]:pr-12">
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
                    className="btn-secondary-round transition max-sm:absolute max-sm:right-0 max-sm:top-0"
                    aria-label="Close"
                    onClick={() => setSelected(null)}
                  >
                    <EcorideCloseIcon sx={{ fontSize: 20 }} />
                  </button>
                }
              />
            </div>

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
            <dl className="grid grid-cols-1 gap-2 max-sm:grid-cols-2 sm:grid-cols-2 border-t border-border mt-4 mb-4 -mx-4 px-4 pt-4">
              {([
                ['Referral Code', selected.code],
                ['Code Status', selected.codeIsActive ? 'Active' : 'Inactive'],
                ['Status', referralStatusLabel(selected.status)],
                ['Referred At', formatDate(selected.createdAt)],
                [
                  'Credited At',
                  selected.completedAt ? formatDate(selected.completedAt) : '—',
                ],
                [
                  'Rewards Credited',
                  formatMoney(
                    selected.status === 'completed'
                      ? selected.referrerReward + selected.referredReward
                      : 0,
                  ),
                ],
                ['Referrer', selected.referrerName],
                ['Referrer Phone', <ContactPhone phone={selected.referrerPhone} fallbackText="—" />],
                ['Referrer Wallet', selected.referrerWalletHandle ?? '—'],
                ['Referrer Reward', formatMoney(selected.referrerReward)],
                ['Referred Rider', selected.referredName],
                ['Rider Phone', <ContactPhone phone={selected.referredPhone} fallbackText="—" />],
                ['Rider Wallet', selected.referredWalletHandle ?? '—'],
                ['Rider Reward', formatMoney(selected.referredReward)],
                ['Referral ID', selected.id],
                ['Referral Code ID', selected.referralCodeId],
                ['Referrer User ID', selected.referrerUserId],
                ['Referred User ID', selected.referredUserId],
              ] as const).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground mb-1">
                    {label}
                  </dt>
                  <dd className="text-sm text-foreground break-words max-sm:text-xs">
                    {value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
            <div className={`${PANEL_BOTTOM_STYLE} mt-auto max-sm:flex-wrap`}>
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
