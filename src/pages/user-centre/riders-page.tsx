import { FavoriteDriversPanel } from '@/components/favorite-drivers-panel';
import {
  acquisitionDays,
  acquisitionMatchesSelection,
  acquisitionPeriodLabel,
  parseRiderAcquisitionMetrics,
} from '../../utils/rider-acquisition';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import { InputControl } from '../../components/form-controls';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
// import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import { getRiders } from '../../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  DataPagination,
  LongPressTableRow,
  MetricCard,
  MetricsGridFive,
  PageHeader,
  ProfilePicturePortal,
  ResponsiveDataSurface,
  RiderDetailsDialog,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  WalletAuditDrawer,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  ListRidersQuery,
  RidersListResponse,
  RiderSummary,
} from '../../types';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMoney } from '../../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';
import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
import type { BookingPassenger } from '../../admin-bookings-api';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';

const riderStatusOptions = [
  { value: 'all', label: 'All riders' },
  { value: 'active', label: 'Active riders' },
  { value: 'inactive', label: 'Inactive riders' },
];

const riderSortOptions = [
  { value: 'rating', label: 'Highest rating' },
  { value: 'last_session', label: 'Most recent session' },
  { value: 'created_at', label: 'Newest first' },
  { value: 'name', label: 'Name' },
  { value: 'rides', label: 'Most rides' },
  { value: 'spent', label: 'Highest spend' },
  {
    value: 'wallet_balance',
    label: 'Highest wallet balance',
  },
  { value: 'app_version', label: 'App Version' },
];

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function getRiderStatusBadge(isActive: boolean) {
  return isActive ? 'badge badge-green' : 'badge badge-red';
}

function formatPlatformRatio(androidRiders: number, iosRiders: number) {
  if (iosRiders === 0) return androidRiders === 0 ? '—' : '∞ : 1';

  const ratio = (androidRiders / iosRiders).toFixed(1).replace(/\.0$/, '');
  return `${ratio} : 1`;
}

function PlatformValue({
  platform,
  appVersion,
}: {
  platform?: string;
  appVersion?: string;
}) {
  const normalizedPlatform = platform?.toLowerCase();
  // Rider web app sessions (platform "web") come from app.ecoridemw.com.
  if (normalizedPlatform === 'web')
    return (
      <div
        className="inline-flex items-center gap-1.5 text-xs text-foreground"
        title={`Web · app.ecoridemw.com${appVersion ? ` · v${appVersion.replace(/^v/i, '')}` : ''}`}
      >
        <span className="font-medium font-mono">app.ecoridemw.com</span>
        <LanguageOutlinedIcon
          sx={{ fontSize: 16 }}
          className="text-muted-foreground"
          aria-label="web"
        />
      </div>
    );
  const Icon =
    normalizedPlatform === 'android'
      ? AndroidIcon
      : normalizedPlatform === 'ios'
        ? AppleIcon
        : null;

  if (!Icon) return <span className="text-sm text-muted-foreground">—</span>;

  return (
    <div
      className="inline-flex items-center gap-1.5 text-xs text-foreground"
      title={`${normalizedPlatform}${appVersion ? ` ${appVersion}` : ''}`}
    >
      {appVersion ? (
        <span className="font-medium font-mono">
          v{appVersion.replace(/^v/i, '')}
        </span>
      ) : null}
      <Icon
        sx={{ fontSize: 16 }}
        className="text-muted-foreground"
        aria-label={normalizedPlatform}
      />
    </div>
  );
}

export default function RidersPage() {
  const { user } = useAuth();
  const canAuditWallets = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState<ListRidersQuery>({
    page: 1,
    pageSize: 100,
    sortBy: 'created_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();
  const [profilePicture, setProfilePicture] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [openActionsRiderId, setOpenActionsRiderId] = useState<string | null>(
    null,
  );
  const [favoriteRiderId, setFavoriteRiderId] = useState<string | null>(null);
  const [bookingRider, setBookingRider] = useState<BookingPassenger | null>(
    null,
  );
  const [walletRider, setWalletRider] = useState<RiderSummary | null>(null);
  const selectedRiderId = searchParams.get('riderId');

  const setSelectedRiderId = (riderId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (riderId) {
      nextParams.set('riderId', riderId);
    } else {
      nextParams.delete('riderId');
      nextParams.delete('walletAudit');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const { period, setPeriod, bounds } = useAdminPeriod();
  const request: ListRidersQuery = {
    ...query,
    fromUtc: bounds.fromUtc,
    toUtc: bounds.toUtc,
    acquisitionWindowDays: acquisitionDays(bounds),
  };
  const ridersQuery = useQuery<RidersListResponse>({
    queryKey: adminQueryKeys.riders.list(request),
    queryFn: () => getRiders(request),
    enabled: !bounds.error,
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const riders = ridersQuery.data?.riders ?? [];
  const totalPages = ridersQuery.data?.totalPages ?? 1;
  const sessionMetrics = ridersQuery.data?.sessionMetrics;
  const acquisition = parseRiderAcquisitionMetrics(sessionMetrics);
  const selectedAcquisition =
    !bounds.error &&
    !ridersQuery.isPlaceholderData &&
    acquisitionMatchesSelection(acquisition, request)
      ? acquisition
      : undefined;
  const lifecycleMetrics = ridersQuery.data?.lifecycleMetrics;
  const androidRiders = sessionMetrics?.androidRiders ?? 0;
  const iosRiders = sessionMetrics?.iosRiders ?? 0;

  const pageTotals = useMemo(() => {
    return riders.reduce(
      (acc, rider) => {
        acc.totalSpent += rider.totalAmountSpent;
        return acc;
      },
      { totalSpent: 0 },
    );
  }, [riders]);

  const renderRiderActions = (rider: RiderSummary) => {
    const riderId = rider.id;
    return (
      <RowActionsMenu
        open={openActionsRiderId === riderId}
        onOpenChange={(open) =>
          setOpenActionsRiderId((current) =>
            open ? riderId : current === riderId ? null : current,
          )
        }
        items={[
          {
            label: 'Book a ride',
            onSelect: () =>
              setBookingRider({
                userId: riderId,
                name: rider.fullName,
                phone: rider.phone,
              }),
          },
          {
            label: 'See Favorite Drivers',
            onSelect: () => setFavoriteRiderId(riderId),
          },
          {
            label: 'View Details',
            onSelect: () => setSelectedRiderId(riderId),
          },
          ...(canAuditWallets
            ? [
                {
                  label: 'View Wallet',
                  onSelect: () => setWalletRider(rider),
                },
              ]
            : []),
        ]}
      />
    );
  };

  if (ridersQuery.isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0">
        <p
          role="alert"
          className="text-sm text-red-600 max-sm:text-xs"
        >
          Failed to load riders.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <PageHeader
          title="Riders"
          subtitle="Consumer account operations with ride frequency, spend, and lifecycle context."
        />

        <MetricsGridFive>
          <MetricCard
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total Riders"
            value={ridersQuery.data?.totalCount?.toLocaleString() ?? '—'}
            note="all accounts in current filter scope"
          />
          <MetricCard
            icon={<HistoryOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Active / Deleted Accounts %"
            value={
              lifecycleMetrics ? (
                <>
                  <span
                    className="text-green-700"
                    aria-label="Active accounts"
                  >
                    {lifecycleMetrics.activePercentage.toFixed(1)}%
                  </span>
                  {' / '}
                  <span
                    className="text-red-600"
                    aria-label="Permanently deleted accounts"
                  >
                    {lifecycleMetrics.deletedPercentage.toFixed(1)}%
                  </span>
                </>
              ) : (
                '—'
              )
            }
            note={
              lifecycleMetrics ? (
                <>
                  {lifecycleMetrics.recentlyActiveRiders.toLocaleString()}{' '}
                  active /{' '}
                  {lifecycleMetrics.permanentlyDeletedRiders.toLocaleString()}{' '}
                  permanently deleted
                  {/* {' · last '} */}
                  {/* {lifecycleMetrics.windowDays} days · global population {lifecycleMetrics.population.toLocaleString()} */}
                  {/* {!lifecycleMetrics.hasFullDeletionWindow && ( */}
                  {/* <span className="block"> */}
                  {/* {lifecycleMetrics.deletionTrackingStartedAt */}
                  {/* ? `Partial deletion history · tracked since ${formatDate(lifecycleMetrics.deletionTrackingStartedAt)}` */}
                  {/* : 'Deletion history coverage unavailable'} */}
                  {/* </span> */}
                  {/* )} */}
                </>
              ) : (
                'Account lifecycle metrics unavailable'
              )
            }
          />
          <MetricCard
            icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Spend On Page"
            value={formatMoney(pageTotals.totalSpent)}
            note="total rider spend in view"
          />
          <MetricCard
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Recent Acquisitions %"
            value={
              selectedAcquisition
                ? `${selectedAcquisition.recentAcquisitionPercentage.toFixed(1)}%`
                : '—'
            }
            note={
              selectedAcquisition
                ? `${selectedAcquisition.recentlyAcquiredRiders.toLocaleString()} joined ${acquisitionPeriodLabel(period)} · of all matching riders`
                : 'Acquisition metrics unavailable'
            }
          />
          <MetricCard
            label="Android : iOS in Riders"
            value={
              sessionMetrics
                ? formatPlatformRatio(androidRiders, iosRiders)
                : '—'
            }
            note={
              sessionMetrics
                ? `${androidRiders.toLocaleString()} Android · ${iosRiders.toLocaleString()} iOS · ${sessionMetrics.otherOrUnknownRiders.toLocaleString()} other`
                : 'Platform ratio unavailable'
            }
          />
        </MetricsGridFive>

        <DataCard>
          <DataCardHeader>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
              <div className="relative">
                <InputControl
                  type="text"
                  value={searchInput}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setSearchInput(nextValue);
                    setQuery((current) => ({
                      ...current,
                      search: nextValue.trim() || undefined,
                      page: 1,
                    }));
                  }}
                  placeholder="Search riders by name, email, phone, or user ID"
                  className="input-corporate rounded-full"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
              </div>

              <SelectorMenu
                menuRef={statusMenu.menuRef}
                isOpen={statusMenu.isOpen}
                selectedLabel={
                  riderStatusOptions.find(
                    (option) =>
                      option.value ===
                      (query.isActive === undefined
                        ? 'all'
                        : query.isActive
                          ? 'active'
                          : 'inactive'),
                  )?.label ?? 'All riders'
                }
                options={riderStatusOptions}
                onToggle={statusMenu.toggleMenu}
                onSelect={(value) => {
                  setQuery((current) => ({
                    ...current,
                    isActive: value === 'all' ? undefined : value === 'active',
                    page: 1,
                  }));
                  statusMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />

              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={
                  riderSortOptions.find(
                    (option) => option.value === (query.sortBy ?? 'created_at'),
                  )?.label ?? 'Newest first'
                }
                options={riderSortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(selectedValue) => {
                  const value = (selectedValue || 'created_at') as Exclude<
                    ListRidersQuery['sortBy'],
                    undefined
                  >;
                  const nextSortOrder: Record<string, 'asc' | 'desc'> = {
                    rating: 'desc',
                    created_at: 'desc',
                    name: 'asc',
                    rides: 'desc',
                    spent: 'desc',
                    wallet_balance: 'desc',
                    app_version: 'desc',
                    last_session: 'desc',
                  };
                  setQuery((current) => ({
                    ...current,
                    sortBy: value,
                    sortOrder: nextSortOrder[value] ?? 'desc',
                    page: 1,
                  }));
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
            <AdminPeriodSelector
              label="Joined"
              value={period}
              onChange={(next) => {
                setPeriod(next);
                setQuery((current) => ({
                  ...current,
                  page: 1,
                }));
              }}
            />
          </DataCardHeader>

          {bounds.error ? null : ridersQuery.isLoading ? (
            <div className="flex h-48 items-center justify-center rounded-md border border-border bg-background max-sm:!rounded-none max-sm:border-0">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
          ) : riders.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:p-8 max-sm:text-xs">
              No riders found for this filter.
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={riders.map((rider) => {
                const riderId = rider.id;
                return (
                  <div
                    key={riderId}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {rider.profilePictureUrl ? (
                          <button
                            type="button"
                            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full"
                            onClick={() =>
                              setProfilePicture({
                                url: rider.profilePictureUrl!,
                                name: rider.fullName,
                              })
                            }
                            aria-label={`View ${rider.fullName}'s profile picture`}
                          >
                            <img
                              src={rider.profilePictureUrl}
                              alt=""
                              className="h-11 w-11 rounded-full object-cover"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted admin-text-caption font-medium"
                            onClick={() => setSelectedRiderId(riderId)}
                            aria-label={`View ${rider.fullName}`}
                          >
                            {getInitials(rider.fullName)}
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-touch-target min-w-0 flex-1 text-left"
                          onClick={() => setSelectedRiderId(riderId)}
                        >
                          <span
                            className={`block max-w-full [overflow-wrap:anywhere] ${LINK_STYLE_1}`}
                          >
                            {rider.fullName}
                          </span>
                          <ContactCell
                            email={rider.email}
                            phone={rider.phone}
                            primaryClassName="admin-text-caption [overflow-wrap:anywhere]"
                            secondaryClassName="admin-text-caption [overflow-wrap:anywhere]"
                            fallbackText="-"
                          />
                        </button>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={getRiderStatusBadge(rider.isActive)}>
                          {rider.isActive ? 'Active' : 'Inactive'}
                        </span>
                        {renderRiderActions(rider)}
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2">
                      <div>
                        <p className="admin-mobile-stat-label">
                          Rating (Rides)
                        </p>
                        <p className="admin-mobile-stat-value font-medium">
                          ★{' '}
                          {rider.rating == null ? '—' : rider.rating.toFixed(2)}{' '}
                          ({rider.totalRides.toLocaleString()})
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">App Version</p>
                        <PlatformValue
                          platform={rider.platform}
                          appVersion={rider.appVersion}
                        />
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Total Spent</p>
                        <p className="admin-mobile-stat-value font-medium">
                          {formatMoney(rider.totalAmountSpent)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Wallet Balance
                        </p>
                        <p className="admin-mobile-stat-value font-medium">
                          {rider.totalWalletBalance == null
                            ? '—'
                            : formatMoney(rider.totalWalletBalance)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Joined</p>
                        <p className="admin-mobile-stat-value">
                          {formatDate(rider.createdAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Last Ride</p>
                        <p className="admin-mobile-stat-value">
                          {formatDate(rider.lastRideAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Last Session</p>
                        <p className="admin-mobile-stat-value">
                          {formatDate(rider.lastSessionAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface id="table-riders-directory">
                  <StandardTable
                    id="riders-directory"
                    sortMode="server"
                    sort={{
                      key: query.sortBy ?? 'created_at',
                      direction:
                        query.sortOrder === 'asc' ? 'ascending' : 'descending',
                    }}
                    onSortChange={(sort) =>
                      setQuery((current) => ({
                        ...current,
                        sortBy: sort.key as ListRidersQuery['sortBy'],
                        sortOrder:
                          sort.direction === 'ascending' ? 'asc' : 'desc',
                        page: 1,
                      }))
                    }
                    className="min-w-[1320px]"
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          sortKey="name"
                          className="w-[224px]"
                        >
                          Rider
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="status"
                          className="w-[100px] text-left"
                        >
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="app_version"
                          className="w-[120px]"
                        >
                          App Version
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="rating"
                          className="w-[110px] text-right"
                        >
                          Rating (Rides)
                        </StandardHeadCell>
                        {/* <StandardHeadCell
                      sortKey="rides"
                      className="w-[102px] text-right"
                    >
                      Total Rides
                    </StandardHeadCell> */}
                        <StandardHeadCell
                          sortKey="spent"
                          className="w-[120px] text-right"
                        >
                          Total Spent
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="wallet_balance"
                          className="w-[120px] text-right"
                        >
                          Wallet Balance
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="created_at"
                          className="w-[132px]"
                        >
                          Joined
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="last_ride"
                          className="w-[132px]"
                        >
                          Last Ride
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="last_session"
                          className="w-[132px]"
                        >
                          Last Session
                        </StandardHeadCell>
                        <StandardHeadCell className={TABLE_STYLE_ROW_ACTIONS}>
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {riders.map((rider) => {
                        const riderId = rider.id;

                        return (
                          <LongPressTableRow
                            key={riderId}
                            className="hover:bg-muted/40"
                            onLongPress={() => setOpenActionsRiderId(riderId)}
                          >
                            <td className="px-4 py-2">
                              <div className="flex items-center gap-2">
                                {rider.profilePictureUrl ? (
                                  <button
                                    type="button"
                                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full"
                                    onClick={() =>
                                      setProfilePicture({
                                        url: rider.profilePictureUrl!,
                                        name: rider.fullName,
                                      })
                                    }
                                    aria-label={`View ${rider.fullName}'s profile picture`}
                                  >
                                    <img
                                      src={rider.profilePictureUrl}
                                      alt=""
                                      className="h-10 w-10 rounded-full object-cover"
                                    />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                                    onClick={() => setSelectedRiderId(riderId)}
                                    aria-label={`View ${rider.fullName}`}
                                  >
                                    {getInitials(rider.fullName)}
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    className={`block max-w-full ${LINK_STYLE_1}`}
                                    onClick={() => setSelectedRiderId(riderId)}
                                  >
                                    {rider.fullName}
                                  </button>
                                  <ContactCell
                                    email={rider.email}
                                    phone={rider.phone}
                                    primaryClassName="truncate text-xs text-muted-foreground"
                                    secondaryClassName="truncate text-xs text-muted-foreground"
                                    fallbackText="-"
                                  />
                                </div>
                              </div>
                            </td>
                            {/* Active status */}
                            <td className="px-4 py-2">
                              <span
                                className={getRiderStatusBadge(rider.isActive)}
                              >
                                {rider.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            {/* Platform & App Version */}
                            <td className="px-4 py-2">
                              <PlatformValue
                                platform={rider.platform}
                                appVersion={rider.appVersion}
                              />
                            </td>
                            {/* Rating */}
                            <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                ★{' '}
                                {rider.rating == null
                                  ? '—'
                                  : rider.rating.toFixed(2)}
                              </span>
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                                {rider.totalRides.toLocaleString()}
                              </span>
                            </td>
                            {/* Total Rides */}
                            {/* <td className="px-4 py-2 text-right text-xs text-foreground">
                          {rider.totalRides.toLocaleString()}
                        </td> */}
                            <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                              {formatMoney(rider.totalAmountSpent)}
                            </td>
                            <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                              {rider.totalWalletBalance == null
                                ? '—'
                                : formatMoney(rider.totalWalletBalance)}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={rider.createdAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-muted-foreground"
                            >
                              {formatDate(rider.createdAt)}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={rider.lastRideAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-muted-foreground"
                            >
                              {formatDate(rider.lastRideAt)}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={rider.lastSessionAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-muted-foreground"
                            >
                              {formatDate(rider.lastSessionAt)}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 text-right">
                              {renderRiderActions(rider)}
                            </td>
                          </LongPressTableRow>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}

          <DataPagination
            page={query.page ?? 1}
            totalPages={Math.max(totalPages, 1)}
            canPrev={(query.page ?? 1) > 1}
            canNext={(query.page ?? 1) < totalPages}
            onPrev={() =>
              setQuery((current) => ({
                ...current,
                page: Math.max((current.page ?? 1) - 1, 1),
              }))
            }
            onNext={() =>
              setQuery((current) => ({
                ...current,
                page: (current.page ?? 1) + 1,
              }))
            }
            pageSize={query.pageSize ?? 12}
            onPageSizeChange={(size) =>
              setQuery((current) => ({
                ...current,
                pageSize: size,
                page: 1,
              }))
            }
            pageSizeOptions={[12, 24, 48, 96]}
            totalCount={ridersQuery.data?.totalCount}
          />
        </DataCard>
      </div>

      {favoriteRiderId && (
        <FavoriteDriversPanel
          riderId={favoriteRiderId}
          onClose={() => setFavoriteRiderId(null)}
        />
      )}
      {bookingRider ? (
        <AdminRideBookingDialog
          key={bookingRider.userId}
          initialLeadPassenger={bookingRider}
          onClose={() => setBookingRider(null)}
        />
      ) : null}
      {selectedRiderId ? (
        <RiderDetailsDialog
          riderId={selectedRiderId}
          onClose={() => setSelectedRiderId(null)}
        />
      ) : null}
      {canAuditWallets && walletRider ? (
        <WalletAuditDrawer
          key={walletRider.id}
          wallet={{
            userId: walletRider.id,
            name: walletRider.fullName,
            email: walletRider.email,
            phone: walletRider.phone,
          }}
          onClose={() => setWalletRider(null)}
        />
      ) : null}
      <ProfilePicturePortal
        imageUrl={profilePicture?.url ?? null}
        alt={profilePicture?.name ?? 'Rider'}
        onClose={() => setProfilePicture(null)}
      />
    </>
  );
}
