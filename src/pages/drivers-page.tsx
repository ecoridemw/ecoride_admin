import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import OnlinePredictionOutlinedIcon from '@mui/icons-material/OnlinePredictionOutlined';
import { activateDriver, deactivateDriver, getDrivers, getStats } from '../api';
import {
  ContactCell,
  LongPressTableRow,
  PageHeader,
  ProfilePicturePortal,
  RowActionsMenu,
  ScrollableTabNav,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  TargetedDisbursementDialog,
  type ScrollableTabNavItem,
} from '../components';
import { useAuth } from '../context/auth-context';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { DriverFinancialPositionCandidate, DriverSummary, ListDriversQuery } from '../types';
import { hasAdminTier } from '../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { formatMK } from '../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';

const driverStatusFilterOptions = [
  { value: '', label: 'All statuses' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'busy', label: 'Busy' },
  { value: 'on_trip', label: 'On Trip' },
];

const driverSortOptions = [
  { value: 'created_at', label: 'Newest' },
  { value: 'name', label: 'Name' },
  { value: 'rating', label: 'Rating' },
  { value: 'trips', label: 'Trips' },
  { value: 'vehicles', label: 'Vehicles' },
];

const DRIVER_POSITION_THRESHOLD_MWK = 100;

function isDriverOwed(balance: number | null | undefined) {
  return (balance ?? 0) >= DRIVER_POSITION_THRESHOLD_MWK;
}

function isDriverOwing(balance: number | null | undefined) {
  return (balance ?? 0) <= -DRIVER_POSITION_THRESHOLD_MWK;
}

const corporateFilterOptions = [
  { value: '', label: 'All drivers' },
  { value: 'true', label: 'Corporate' },
  { value: 'false', label: 'Individual' },
];

function driverFinancialPosition(driver: {
  financialPositionStatus: string;
  currentNetBalance: number;
  pendingDisbursementAmount: number;
}) {
  const status = driver.financialPositionStatus;
  if (status === 'payout_pending') {
    return { label: `Payout pending · ${formatMK(driver.pendingDisbursementAmount)}`, className: 'bg-amber-100 text-amber-700' };
  }
  if (status === 'method_required') {
    return { label: 'Method required', className: 'bg-orange-100 text-orange-700' };
  }
  if (status === 'payout_hold') {
    return { label: 'Payout hold', className: 'bg-red-100 text-red-700' };
  }
  if (status === 'due') {
    return { label: `Due ${formatMK(driver.currentNetBalance)}`, className: 'bg-emerald-100 text-emerald-700' };
  }
  if (status === 'owing') {
    return { label: `Owing ${formatMK(Math.abs(driver.currentNetBalance))}`, className: 'bg-red-100 text-red-700' };
  }
  return { label: 'Settled', className: 'bg-gray-100 text-gray-700' };
}

export default function DriversPage() {
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();
  const corporateMenu = useDropdownMenu();

  const viewParam = (searchParams.get('view') ?? '').toLowerCase();
  const view: 'active' | 'deactivated' = viewParam === 'deactivated' ? 'deactivated' : 'active';
  const isActiveView = view === 'active';

  const [query, setQuery] = useState<ListDriversQuery & { approvalStatus?: string }>({
    page: 1,
    pageSize: 10,
    sortBy: 'created_at',
    sortOrder: 'desc',
    isActive: true,
    approvalStatus: 'approved',
  });
  const [searchInput, setSearchInput] = useState('');
  const [profilePicture, setProfilePicture] = useState<{ url: string; name: string } | null>(null);
  const [openActionsDriverId, setOpenActionsDriverId] = useState<string | null>(null);
  const [disbursementDriver, setDisbursementDriver] = useState<DriverFinancialPositionCandidate | null>(null);

  useEffect(() => {
    setQuery((prev) => ({
      ...prev,
      isActive: isActiveView,
      approvalStatus: isActiveView ? 'approved' : undefined,
      page: 1,
    }));
  }, [isActiveView]);

  const { data, isLoading, error } = useQuery({
    queryKey: adminQueryKeys.drivers.list(query),
    queryFn: () => getDrivers(query),
  });

  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.stats.all,
    queryFn: getStats,
    refetchInterval: adminPollingTiers.frequent,
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
    },
  });

  const activateMutation = useMutation({
    mutationFn: activateDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
    },
  });

  const activeDriversCount = stats?.activeDrivers ?? (isActiveView ? data?.totalCount : undefined);
  const deactivatedDriversCount = stats
    ? Math.max(stats.totalDrivers - stats.activeDrivers, 0)
    : (!isActiveView ? data?.totalCount : undefined);

  const tabs: ScrollableTabNavItem<'active' | 'deactivated'>[] = [
    { value: 'active', label: 'Active Drivers', count: activeDriversCount },
    { value: 'deactivated', label: 'Deactivated/Removed', count: deactivatedDriversCount },
  ];

  const displayedDrivers = useMemo(
    () => (data?.drivers ?? []).filter((driver) => (query.isCorporateDriver === undefined ? true : driver.isCorporateDriver === query.isCorporateDriver)),
    [data?.drivers, query.isCorporateDriver],
  );
  const statusValue = query.status ?? '';
  const sortValue = query.sortBy ?? 'created_at';
  const corporateValue = query.isCorporateDriver === undefined ? '' : String(query.isCorporateDriver);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery((prev) => ({ ...prev, search: searchInput, page: 1 }));
  };

  const openDisbursement = (driver: DriverSummary) => {
    const ineligibilityReason =
      !isDriverOwed(driver.currentNetBalance)
        ? 'This driver is not currently owed money.'
        : driver.matureAvailableBalance <= 0
          ? 'No mature balance is currently available.'
          : driver.payoutMethodRequired
            ? 'A verified default payout method is required.'
            : driver.disbursementHoldUntil
              ? 'An active disbursement hold is applied.'
              : driver.pendingDisbursementAmount > 0
                ? 'A payout is already pending.'
                : null;
    setDisbursementDriver({
      driverId: driver.id,
      driverName: driver.fullName,
      email: driver.email,
      phone: driver.phone,
      currentNetBalance: driver.currentNetBalance,
      matureAvailableBalance: driver.matureAvailableBalance,
      pendingReservedAmount: driver.pendingDisbursementAmount,
      position: isDriverOwed(driver.currentNetBalance) ? 'owed' : isDriverOwing(driver.currentNetBalance) ? 'owing' : 'settled',
      eligibleForDisbursement: ineligibilityReason == null,
      ineligibilityReason,
      payoutMethodType: driver.defaultPayoutMethodType,
      payoutMethodMasked: driver.defaultPayoutMethodMasked,
      disbursementHoldUntil: driver.disbursementHoldUntil,
    });
  };

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-600">Failed to load drivers</p>
      </div>
    );
  }

  const pendingApprovals = stats?.pendingApprovalCount ?? 0;
  const driversOnTrip = stats?.onTripDrivers ?? 0;
  const onlineDrivers = stats?.onlineDrivers ?? 0;
  const flaggedAccounts = (stats?.pendingKycCount ?? 0) + (stats?.expiringLicensesCount ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          title="Drivers"
          subtitle="Operational view of onboarding, availability, and account health."
        />
        <Link to="/drivers/new" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-muted">
          <AddOutlinedIcon sx={{ fontSize: 16 }} />
          Register Driver
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard icon={<SupervisorAccountOutlinedIcon sx={{ fontSize: 16 }} />} label="Total Active Drivers" value={stats?.activeDrivers ?? 0} note="currently verified and enabled" />
        <MetricCard icon={<OnlinePredictionOutlinedIcon sx={{ fontSize: 16 }} />} label="Online Drivers" value={onlineDrivers} note="currently available for rides" />
        <MetricCard icon={<PersonAddAltOutlinedIcon sx={{ fontSize: 16 }} />} label="Pending Approvals" value={pendingApprovals} note="awaiting review workflow" />
        <MetricCard icon={<LocalTaxiOutlinedIcon sx={{ fontSize: 16 }} />} label="Drivers On Trip" value={driversOnTrip} note="in-progress rides right now" />
        <MetricCard icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: 16 }} />} label="Flagged Accounts" value={flaggedAccounts} note="KYC + expiring license risks" />
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-white dark:bg-slate-950 p-3 shadow-sm">
        <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <ScrollableTabNav
            className="flex-1"
            items={tabs}
            activeValue={view}
            onChange={(nextView) => {
              const next = new URLSearchParams(searchParams);
              next.set('view', nextView);
              setSearchParams(next, { replace: true });
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_180px_180px_180px]">
          <form onSubmit={onSearch} className="relative">
            <input
              type="text"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email, phone, or license"
              className="input-corporate rounded-full"
              style={{ paddingLeft: '2.6rem' }}
            />
            <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          </form>

          <SelectorMenu
            menuRef={statusMenu.menuRef}
            isOpen={statusMenu.isOpen}
            selectedLabel={driverStatusFilterOptions.find((option) => option.value === statusValue)?.label ?? 'All statuses'}
            options={driverStatusFilterOptions}
            onToggle={statusMenu.toggleMenu}
            onSelect={(value) => {
              setQuery((prev) => ({ ...prev, status: value || undefined, page: 1 }));
              statusMenu.closeMenu();
            }}
            wrapperClassName="w-full"
          />

          <SelectorMenu
            menuRef={sortMenu.menuRef}
            isOpen={sortMenu.isOpen}
            selectedLabel={driverSortOptions.find((option) => option.value === sortValue)?.label ?? 'Newest'}
            options={driverSortOptions}
            onToggle={sortMenu.toggleMenu}
            onSelect={(value) => {
              const nextSort = value;
              const preferredSortOrder: Record<string, 'asc' | 'desc'> = {
                created_at: 'desc',
                name: 'asc',
                rating: 'desc',
                trips: 'desc',
                vehicles: 'desc',
              };
              setQuery((prev) => ({
                ...prev,
                sortBy: nextSort,
                sortOrder: preferredSortOrder[nextSort] ?? 'desc',
                page: 1,
              }));
              sortMenu.closeMenu();
            }}
            wrapperClassName="w-full"
          />

          <SelectorMenu
            menuRef={corporateMenu.menuRef}
            isOpen={corporateMenu.isOpen}
            selectedLabel={corporateFilterOptions.find((option) => option.value === corporateValue)?.label ?? 'All drivers'}
            options={corporateFilterOptions}
            onToggle={corporateMenu.toggleMenu}
            onSelect={(value) => {
              setQuery((prev) => ({
                ...prev,
                isCorporateDriver: value === '' ? undefined : value === 'true',
                page: 1,
              }));
              corporateMenu.closeMenu();
            }}
            wrapperClassName="w-full"
          />
        </div>

        {isLoading ? (
          <div className="flex h-44 items-center justify-center rounded-md border border-border bg-background">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
          </div>
        ) : (
          <>
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr className="border-b border-border">
                    <StandardHeadCell className="w-[270px]">Driver</StandardHeadCell>
                    <StandardHeadCell className="w-[130px]">License</StandardHeadCell>
                    <StandardHeadCell className="w-[100px]">Status</StandardHeadCell>
                    <StandardHeadCell className="w-[110px]">Profile</StandardHeadCell>
                    <StandardHeadCell className="w-[80px] text-right">Rating</StandardHeadCell>
                    <StandardHeadCell className="w-[100px] text-right">Total Rides</StandardHeadCell>
                    <StandardHeadCell className="w-[110px] text-right">Earnings</StandardHeadCell>
                    <StandardHeadCell className="w-[170px]">Financial Position</StandardHeadCell>
                    <StandardHeadCell className="w-[80px] text-left">Vehicles</StandardHeadCell>
                    <StandardHeadCell className="sticky-actions-head w-[80px] text-right">Actions</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                  {displayedDrivers.map((driver) => (
                    <LongPressTableRow
                      key={driver.id}
                      className="hover:bg-muted/40"
                      onLongPress={() => setOpenActionsDriverId(driver.id)}
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          {driver.profilePictureUrl ? (
                            <button
                              type="button"
                              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
                              onClick={() => setProfilePicture({ url: driver.profilePictureUrl!, name: driver.fullName })}
                              aria-label={`View ${driver.fullName}'s profile picture`}
                            >
                              <img src={driver.profilePictureUrl} alt="" className="h-9 w-9 object-cover" />
                            </button>
                          ) : (
                            <Link
                              to={`/drivers/${driver.id}`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
                              aria-label={`View ${driver.fullName}`}
                            >
                              <span className="text-xs font-semibold text-muted-foreground">
                                {driver.fullName
                                  .split(' ')
                                  .map((part) => part[0])
                                  .join('')}
                              </span>
                            </Link>
                          )}
                          <div className="min-w-0">
                            <Link to={`/drivers/${driver.id}`} className="block truncate font-medium text-foreground hover:text-primary">
                              {driver.fullName}
                            </Link>
                            <ContactCell
                              email={driver.email}
                              phone={driver.phone}
                              primaryClassName="truncate text-xs text-muted-foreground"
                              secondaryClassName="truncate text-xs text-muted-foreground"
                              fallbackText="-"
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{driver.licenseNumber || '—'}</td>
                      <td className="px-4 py-2">
                        <span className={`badge ${driver.isActive ? getStatusBadge(driver.status) : 'badge-red'}`}>
                          {driver.isActive ? titleCase(driver.status) : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        <span className={`badge ${driver.isCorporateDriver ? 'badge-blue' : 'badge-gray'}`}>
                          {driver.isCorporateDriver ? 'Corporate' : 'Individual'}
                        </span>
                      </td>
                      {/* Average rating */}
                      <td className="px-4 py-2 text-right text-xs text-foreground">{driver.rating.toFixed(2)}</td>
                      {/* Total rides */}
                      <td className="px-4 py-2 text-right text-xs text-muted-foreground">{driver.totalTrips}</td>
                      {/* Total earnings */}
                      <td className="px-4 py-2 text-right text-xs font-semibold text-foreground">
                        {driver.totalEarnings != null ? formatMK(driver.totalEarnings) : '—'}
                      </td>
                      <td className="px-4 py-2">
                        {(() => {
                          const position = driverFinancialPosition(driver);
                          return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${position.className}`}>{position.label}</span>;
                        })()}
                      </td>
                      {/* Vehicle count */}
                      <td className="px-4 py-2 text-xs text-muted-foreground">{driver.vehicleCount}</td>
                      <td className="sticky-actions-cell px-4 py-2 text-right">
                        <RowActionsMenu
                          open={openActionsDriverId === driver.id}
                          onOpenChange={(open) => setOpenActionsDriverId((current) => (open ? driver.id : current === driver.id ? null : current))}
                          items={[
                            {
                              label: 'View Details',
                              onSelect: () => navigate(`/drivers/${driver.id}`),
                            },
                            ...(isSuperAdmin ? [{
                              label: 'Trigger Disbursement',
                              disabled: !isDriverOwed(driver.currentNetBalance),
                              onSelect: () => openDisbursement(driver),
                            }] : []),
                            driver.isActive
                              ? {
                                  label: 'Deactivate Driver',
                                  tone: 'danger',
                                  disabled: deactivateMutation.isPending,
                                  onSelect: () => {
                                    if (window.confirm('Deactivate this driver?')) deactivateMutation.mutate(driver.id);
                                  },
                                }
                              : {
                                  label: 'Activate Driver',
                                  disabled: activateMutation.isPending,
                                  onSelect: () => activateMutation.mutate(driver.id),
                                },
                          ]}
                          triggerClassName="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                        />
                      </td>
                    </LongPressTableRow>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>

            {/* HNo drivers */}
            {displayedDrivers.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-10 text-center">
                <p className="text-sm font-medium text-foreground">No drivers found</p>
                <p className="mt-1 text-xs text-muted-foreground">Adjust filters or register a new driver.</p>
              </div>
            ) : null}

            {data && data.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <p>
                  Showing {(data.page - 1) * data.pageSize + 1} to {Math.min(data.page * data.pageSize, data.totalCount)} of {data.totalCount} drivers
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQuery((prev) => ({ ...prev, page: (prev.page ?? 1) - 1 }))}
                    disabled={!data.hasPreviousPage}
                    className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuery((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))}
                    disabled={!data.hasNextPage}
                    className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
      <ProfilePicturePortal
        imageUrl={profilePicture?.url ?? null}
        alt={profilePicture?.name ?? 'Driver'}
        onClose={() => setProfilePicture(null)}
      />
      {disbursementDriver ? (
        <TargetedDisbursementDialog
          drivers={[disbursementDriver]}
          onClose={() => setDisbursementDriver(null)}
        />
      ) : null}
    </div>
  );
}

function MetricCard({ label, value, note }: { icon: React.ReactNode; label: string; value: number; note: string }) {
  return (
    <div className="rounded-lg border border-border bg-white dark:bg-slate-950 p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        {/* {icon} */}
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function titleCase(value: string) {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getStatusBadge(status: string) {
  const badges: Record<string, string> = {
    online: 'badge-green',
    offline: 'badge-gray',
    busy: 'badge-yellow',
    on_trip: 'badge-blue',
  };
  return badges[status] ?? 'badge-gray';
}
