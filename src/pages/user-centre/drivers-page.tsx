import { SuspendDriverDialog } from '../../components/suspend-driver-dialog';
import { DriverActivityDrawer } from '../../components/driver-activity-drawer';
import { DriverLeaderboard } from '../../components/driver-leaderboard';
import HotspotHeatmap from '../../components/hotspot-heatmap';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { InputControl } from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import OnlinePredictionOutlinedIcon from '@mui/icons-material/OnlinePredictionOutlined';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import ClearOutlinedIcon from '@mui/icons-material/ClearOutlined';
import {
  activateDriver,
  sendDriverOffline,
  getDriverAppVersionPolicy,
  getDrivers,
  getStats,
  releaseStaleOnTripDriver,
} from '../../api';
import {
  ContactCell,
  DataPagination,
  LongPressTableRow,
  PageHeader,
  ProfilePicturePortal,
  RowActionsMenu,
  DataCard,
  DataCardHeader,
  MetricsGrid,
  MetricCard,
  ScrollableTabNav,
  SelectorMenu,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  TargetedDisbursementDialog,
  RestrictDriverAccessDialog,
  SendDriverUpdateSmsDialog,
  type ScrollableTabNavItem,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  DriverFinancialPositionCandidate,
  DriverSummary,
  ListDriversQuery,
} from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMK } from '../../utils/formatters';
import { isDriverVersionOutdated } from '../../utils/version-utils';
import { EcorideSearchIcon } from '@/icons-barrel';
import {
  LINK_STYLE_1,
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';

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
  { value: 'app_version', label: 'App Version' },
  { value: 'performance', label: 'Rating (Trips)' },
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

function buildVersionComplianceFilterOptions(currentVersion: string | null) {
  if (!currentVersion) {
    return [{ value: 'all', label: 'All App Versions' }];
  }

  return [
    { value: 'all', label: 'All App Versions' },
    {
      value: 'up_to_date',
      label: `Current (v${currentVersion}+)`,
    },
    {
      value: 'outdated',
      label: `Outdated Version (< v${currentVersion})`,
    },
  ];
}

const platformFilterOptions = [
  { value: '', label: 'All Platforms' },
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'Apple (iOS)' },
];

type DriverDirectoryView =
  'active' | 'deactivated' | 'flagged' | 'restricted' | 'unrestricted';

function normalizeDriverPlatform(
  platform?: string,
): 'android' | 'ios' | 'other' {
  const normalizedPlatform = (platform ?? '').trim().toLowerCase();
  if (
    normalizedPlatform.includes('ios') ||
    normalizedPlatform.includes('apple') ||
    normalizedPlatform.includes('iphone')
  ) {
    return 'ios';
  }
  if (normalizedPlatform.includes('android')) return 'android';
  return 'other';
}

function driverFinancialPosition(driver: {
  financialPositionStatus: string;
  currentNetBalance: number;
  pendingDisbursementAmount: number;
}) {
  const status = driver.financialPositionStatus;
  if (status === 'payout_pending') {
    return {
      label: `Payout pending · ${formatMK(driver.pendingDisbursementAmount)}`,
      className: 'badge-yellow',
    };
  }
  if (status === 'method_required') {
    return {
      label: 'Method required',
      className: 'badge-yellow',
    };
  }
  if (status === 'payout_hold') {
    return { label: 'Payout hold', className: 'badge-red' };
  }
  if (status === 'due') {
    return {
      label: `Due ${formatMK(driver.currentNetBalance)}`,
      className: 'badge-green',
    };
  }
  if (status === 'owing') {
    return {
      label: `Owing ${formatMK(Math.abs(driver.currentNetBalance))}`,
      className: 'badge-red',
    };
  }
  return { label: 'Settled', className: 'badge-gray' };
}

function useDebouncedValue<T>(value: T, delayMs: number = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

const LIVE_OVERVIEW_STORAGE_KEY = 'ecoride-admin:drivers:live-overview-open';
const LIVE_OVERVIEW_ID = 'drivers-live-overview';

const PHONE_MEDIA_QUERY = '(max-width: 639px)';

function readLiveOverviewOpen(): boolean {
  try {
    const stored = window.localStorage.getItem(LIVE_OVERVIEW_STORAGE_KEY);
    if (stored !== null) return stored !== 'false';
  } catch {
    // Storage can be blocked; fall through to the device default.
  }
  // Phones start on the driver list; the map and leaderboard open on request.
  return !window.matchMedia(PHONE_MEDIA_QUERY).matches;
}

/**
 * Live map (70%) and driver leaderboard (30%) under the Drivers header. The header's
 * Show/Hide Live Map & Leaderboard button controls it; hidden content is unmounted,
 * which also stops the map and leaderboard polling.
 */
function DriversLiveOverview() {
  return (
    <section
      id={LIVE_OVERVIEW_ID}
      aria-label="Live map and driver leaderboard"
      className="-mx-gutter grid border-t border-border lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]"
    >
      <div className="flex min-w-0 flex-col border-b border-border lg:border-b-0 lg:border-r -mb-4">
        <HotspotHeatmap
          variant="compact"
          defaultZoom={12}
          className="flex-1"
        />
      </div>
      <DriverLeaderboard />
    </section>
  );
}

export default function DriversPage() {
  const [liveOverviewOpen, setLiveOverviewOpen] =
    useState(readLiveOverviewOpen);
  const toggleLiveOverview = () => {
    setLiveOverviewOpen((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(LIVE_OVERVIEW_STORAGE_KEY, String(next));
      } catch {
        // Storage can be blocked; the toggle still works for this visit.
      }
      return next;
    });
  };
  const dialog = useAdminDialog();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canTriggerDisbursement = isSuperAdmin || hasAdminTier(user, 'admin');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();
  const corporateMenu = useDropdownMenu();
  const versionMenu = useDropdownMenu();
  const platformMenu = useDropdownMenu();

  const viewParam = (searchParams.get('view') ?? '').toLowerCase();
  const view: DriverDirectoryView =
    viewParam === 'deactivated'
      ? 'deactivated'
      : viewParam === 'flagged'
        ? 'flagged'
        : viewParam === 'restricted'
          ? 'restricted'
          : viewParam === 'unrestricted'
            ? 'unrestricted'
            : 'active';
  const isActiveView = view === 'active';
  const isFlaggedView = view === 'flagged';
  const isRestrictedView = view === 'restricted';
  const isUnrestrictedView = view === 'unrestricted';

  const [query, setQuery] = useState<
    ListDriversQuery & { approvalStatus?: string }
  >({
    page: 1,
    pageSize: window.matchMedia(PHONE_MEDIA_QUERY).matches ? 20 : 100,
    sortBy: 'performance',
    sortOrder: 'desc',
    isActive: true,
    approvalStatus: 'approved',
    versionStatus: 'all',
  });
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  useEffect(() => {
    const trimmed = debouncedSearch.trim() || undefined;
    setQuery((prev) => {
      if (prev.search === trimmed) return prev;
      return { ...prev, search: trimmed, page: 1 };
    });
  }, [debouncedSearch]);
  const [profilePicture, setProfilePicture] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [openActionsDriverId, setOpenActionsDriverId] = useState<string | null>(
    null,
  );
  const [disbursementDriver, setDisbursementDriver] =
    useState<DriverFinancialPositionCandidate | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<DriverSummary | null>(
    null,
  );
  const [restrictTarget, setRestrictTarget] = useState<DriverSummary | null>(
    null,
  );
  const [smsTarget, setSmsTarget] = useState<DriverSummary | null>(null);
  const [activityDriver, setActivityDriver] = useState<DriverSummary | null>(
    null,
  );
  const [selectedDriversById, setSelectedDriversById] = useState<
    Map<string, DriverSummary>
  >(new Map());
  const selectedDriverIds = useMemo(
    () => new Set(selectedDriversById.keys()),
    [selectedDriversById],
  );
  const [bulkSmsDrivers, setBulkSmsDrivers] = useState<DriverSummary[] | null>(
    null,
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [statusActionError, setStatusActionError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setQuery((prev) => ({
      ...prev,
      isActive:
        isFlaggedView || isRestrictedView || isUnrestrictedView
          ? undefined
          : isActiveView,
      approvalStatus:
        isFlaggedView || isRestrictedView || isUnrestrictedView
          ? undefined
          : isActiveView
            ? 'approved'
            : undefined,
      status: isFlaggedView ? 'flagged' : undefined,
      isRestricted: isRestrictedView
        ? true
        : isUnrestrictedView
          ? false
          : undefined,
      page: 1,
    }));
  }, [isActiveView, isFlaggedView, isRestrictedView, isUnrestrictedView]);

  const { data, isLoading, error } = useQuery({
    queryKey: adminQueryKeys.drivers.list(query),
    queryFn: () => getDrivers(query),
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.stats.all,
    queryFn: getStats,
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: driverAppVersionPolicy, error: driverAppVersionPolicyError } =
    useQuery({
      queryKey: adminQueryKeys.configs.driverAppVersionPolicy,
      queryFn: getDriverAppVersionPolicy,
      staleTime: adminPollingTiers.slow,
    });
  const currentDriverAppVersion =
    driverAppVersionPolicy?.currentVersion.trim() || null;
  const versionComplianceFilterOptions = useMemo(
    () => buildVersionComplianceFilterOptions(currentDriverAppVersion),
    [currentDriverAppVersion],
  );

  const sendOfflineMutation = useMutation({
    mutationFn: sendDriverOffline,
    onMutate: () => {
      setToastMsg(null);
      setStatusActionError(null);
    },
    onSuccess: () => {
      setToastMsg('Driver sent Offline.');
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
    },
    onError: () =>
      setStatusActionError(
        'Could not send this driver offline. Check that they have no active ride and try again.',
      ),
  });

  const activateMutation = useMutation({
    mutationFn: activateDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
    },
  });

  const releaseStaleOnTripMutation = useMutation({
    mutationFn: releaseStaleOnTripDriver,
    onMutate: () => {
      setToastMsg(null);
      setStatusActionError(null);
    },
    onSuccess: () => {
      setToastMsg('Driver returned Online.');
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: ['adminLiveRides'],
      });
    },
    onError: (mutationError) => {
      setStatusActionError(
        mutationError instanceof Error
          ? mutationError.message
          : 'Could not return this driver Online.',
      );
    },
  });

  const activeDriversCount =
    stats?.activeDrivers ?? (isActiveView ? data?.totalCount : undefined);
  const deactivatedDriversCount = stats
    ? Math.max(stats.totalDrivers - stats.activeDrivers, 0)
    : !isActiveView && !isFlaggedView
      ? data?.totalCount
      : undefined;
  const flaggedAccountsCount =
    stats?.flaggedDriversCount ??
    (stats?.pendingKycCount ?? 0) + (stats?.expiringLicensesCount ?? 0);

  const tabs: ScrollableTabNavItem<DriverDirectoryView>[] = [
    {
      value: 'active',
      label: 'Active Drivers',
      count: activeDriversCount,
    },
    {
      value: 'deactivated',
      label: 'Deactivated/Removed',
      count: deactivatedDriversCount,
    },
    {
      value: 'flagged',
      label: 'Flagged Drivers',
      count: flaggedAccountsCount,
    },
    { value: 'restricted', label: 'Restricted Access' },
    {
      value: 'unrestricted',
      label: 'Unrestricted Access',
    },
  ];

  const displayedDrivers = useMemo(() => {
    let list = data?.drivers ?? [];

    const activeSearch = (searchInput || query.search || '')
      .trim()
      .toLowerCase();
    if (activeSearch) {
      const searchDigits = activeSearch.replace(/\D/g, '');
      const localPhone =
        searchDigits.length >= 8
          ? searchDigits.startsWith('0')
            ? searchDigits.slice(1)
            : searchDigits.startsWith('265') && searchDigits.length >= 11
              ? searchDigits.slice(3)
              : searchDigits
          : searchDigits.length > 0
            ? searchDigits
            : '';

      const cleanSearch = activeSearch.replace(/[^a-z0-9]/g, '');

      list = list.filter((driver) => {
        const fullName = driver.fullName?.toLowerCase() ?? '';
        const email = driver.email?.toLowerCase() ?? '';
        const phone = driver.phone?.toLowerCase() ?? '';
        const phoneDigits = driver.phone ? driver.phone.replace(/\D/g, '') : '';
        const license = driver.licenseNumber?.toLowerCase() ?? '';
        const nationalId = driver.nationalId?.toLowerCase() ?? '';
        const driverId = driver.id?.toLowerCase() ?? '';
        const userId = driver.userId?.toLowerCase() ?? '';
        const cleanDriverId = driverId.replace(/[^a-z0-9]/g, '');
        const cleanUserId = userId.replace(/[^a-z0-9]/g, '');

        const matchesId =
          driverId.includes(activeSearch) ||
          userId.includes(activeSearch) ||
          (cleanSearch.length >= 4 &&
            (cleanDriverId.includes(cleanSearch) ||
              cleanUserId.includes(cleanSearch)));

        return (
          fullName.includes(activeSearch) ||
          email.includes(activeSearch) ||
          phone.includes(activeSearch) ||
          (localPhone !== '' && phoneDigits.includes(localPhone)) ||
          license.includes(activeSearch) ||
          nationalId.includes(activeSearch) ||
          matchesId
        );
      });
    }

    if (query.isCorporateDriver !== undefined) {
      list = list.filter(
        (driver) => driver.isCorporateDriver === query.isCorporateDriver,
      );
    }

    if (query.platform) {
      list = list.filter(
        (driver) => normalizeDriverPlatform(driver.platform) === query.platform,
      );
    }

    if (currentDriverAppVersion && query.versionStatus === 'outdated') {
      list = list.filter((driver) =>
        isDriverVersionOutdated(driver.appVersion, currentDriverAppVersion),
      );
    } else if (
      currentDriverAppVersion &&
      query.versionStatus === 'up_to_date'
    ) {
      list = list.filter(
        (driver) =>
          !isDriverVersionOutdated(driver.appVersion, currentDriverAppVersion),
      );
    }

    if (query.isRestricted === true) {
      list = list.filter((driver) => driver.isAccessRestricted);
    } else if (query.isRestricted === false) {
      list = list.filter((driver) => !driver.isAccessRestricted);
    }

    return list;
  }, [
    data?.drivers,
    searchInput,
    query.search,
    query.isCorporateDriver,
    query.platform,
    query.versionStatus,
    query.isRestricted,
    query.sortBy,
    query.sortOrder,
    currentDriverAppVersion,
  ]);
  const statusValue = query.status ?? '';
  const sortValue = query.sortBy ?? 'performance';
  const corporateValue =
    query.isCorporateDriver === undefined
      ? ''
      : String(query.isCorporateDriver);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery((prev) => ({
      ...prev,
      search: searchInput.trim() || undefined,
      page: 1,
    }));
  };

  const openDisbursement = (driver: DriverSummary) => {
    const ineligibilityReason = !isDriverOwed(driver.currentNetBalance)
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
      position: isDriverOwed(driver.currentNetBalance)
        ? 'owed'
        : isDriverOwing(driver.currentNetBalance)
          ? 'owing'
          : 'settled',
      eligibleForDisbursement: ineligibilityReason == null,
      ineligibilityReason,
      payoutMethodType: driver.defaultPayoutMethodType,
      payoutMethodMasked: driver.defaultPayoutMethodMasked,
      disbursementHoldUntil: driver.disbursementHoldUntil,
    });
  };

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0">
        <p
          className="text-sm text-red-500 max-sm:text-xs"
          role="alert"
        >
          Failed to load drivers
        </p>
      </div>
    );
  }

  const renderRowActions = (driver: DriverSummary) => (
    <RowActionsMenu
      open={openActionsDriverId === driver.id}
      onOpenChange={(open) =>
        setOpenActionsDriverId((current) =>
          open ? driver.id : current === driver.id ? null : current,
        )
      }
      items={[
        {
          label: 'View Details',
          onSelect: () => navigate(`/drivers/${driver.id}`),
        },
        {
          label: 'View Live Map',
          onSelect: () =>
            navigate(`/drivers/${encodeURIComponent(driver.id)}/live-tracking`),
        },
        {
          label: driver.isAccessRestricted
            ? 'Lift Restriction'
            : 'Restrict Access / Deactivate',
          onSelect: () => setRestrictTarget(driver),
        },
        ...(isSuperAdmin && driver.approvalStatus === 'approved'
          ? [
              {
                label:
                  driver.suspendedUntil &&
                  new Date(driver.suspendedUntil).getTime() > Date.now()
                    ? `Suspended until ${formatDate(driver.suspendedUntil)}`
                    : 'Temporarily Suspend',
                disabled: Boolean(
                  driver.suspendedUntil &&
                  new Date(driver.suspendedUntil).getTime() > Date.now(),
                ),
                onSelect: () => setSuspendTarget(driver),
              },
            ]
          : []),
        {
          label: 'Send Update SMS',
          onSelect: () => setSmsTarget(driver),
        },
        ...(canTriggerDisbursement
          ? [
              {
                label: 'Trigger Disbursement',
                onSelect: () => openDisbursement(driver),
              },
            ]
          : []),
        ...(isSuperAdmin &&
        driver.status.toLowerCase() === 'on_trip' &&
        !driver.inProgressRideId
          ? [
              {
                label: 'Return Online (stale On Trip)',
                disabled: releaseStaleOnTripMutation.isPending,
                onSelect: async () => {
                  if (
                    await dialog.confirm(
                      'This driver has no linked in-progress ride. Return them Online?',
                    )
                  ) {
                    releaseStaleOnTripMutation.mutate(driver.id);
                  }
                },
              },
            ]
          : []),
        driver.isActive
          ? {
              label: 'Send Offline',
              tone: 'danger',
              disabled: !isSuperAdmin || sendOfflineMutation.isPending,
              onSelect: async () => {
                if (
                  await dialog.confirm(
                    'Send this driver offline? Their account stays active; the selected presence policy controls returning online.',
                  )
                )
                  sendOfflineMutation.mutate(driver.id);
              },
            }
          : {
              label: 'Activate Driver',
              disabled: activateMutation.isPending,
              onSelect: () => activateMutation.mutate(driver.id),
            },
      ]}
      // triggerClassName="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
    />
  );

  const driversOnTrip = stats?.onTripDrivers ?? 0;
  const onlineDrivers = stats?.onlineDrivers ?? 0;

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={view}
          onChange={(nextView) => {
            const next = new URLSearchParams(searchParams);
            next.set('view', nextView);
            setSearchParams(next, { replace: true });
          }}
        />
      </div>

      {/* <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"> */}
      <PageHeader
        title="Drivers"
        subtitle="Operational view of onboarding, availability, and account health."
        right={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary text-xs"
              aria-expanded={liveOverviewOpen}
              aria-controls={LIVE_OVERVIEW_ID}
              onClick={toggleLiveOverview}
            >
              {liveOverviewOpen
                ? 'Hide Live Map & Leaderboard'
                : 'Show Live Map & Leaderboard'}
            </button>
            <button
              type="button"
              className="btn btn-secondary text-xs"
              onClick={() => navigate('/drivers/new')}
              // disabled={detect.isPending}
            >
              Register Driver
            </button>
          </div>
        }
      />

      {liveOverviewOpen ? <DriversLiveOverview /> : null}

      {driverAppVersionPolicyError ? (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
          role="status"
        >
          Driver app-version policy is unavailable. Version compliance labels
          and filters are paused until it reloads.
        </div>
      ) : null}

      {/* </div> */}

      <MetricsGrid>
        <MetricCard
          icon={<SupervisorAccountOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Total Active Drivers"
          value={stats?.activeDrivers ?? 0}
          note={
            <span className="max-sm:hidden">
              currently verified and enabled
            </span>
          }
        />
        <MetricCard
          icon={<OnlinePredictionOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Online Drivers"
          value={onlineDrivers}
          note={
            <span className="max-sm:hidden">currently available for rides</span>
          }
        />
        <MetricCard
          icon={<LocalTaxiOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Drivers On Trip"
          value={driversOnTrip}
          note={
            <span className="max-sm:hidden">in-progress rides right now</span>
          }
        />
        <MetricCard
          icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Flagged Accounts"
          value={flaggedAccountsCount}
          note={
            <span className="max-sm:hidden">KYC + expiring license risks</span>
          }
        />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_135px_135px_135px_240px_180px]">
            <form
              onSubmit={onSearch}
              className="relative"
            >
              <InputControl
                type="text"
                value={searchInput}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setSearchInput(nextValue);
                  if (!nextValue.trim()) {
                    setQuery((prev) =>
                      prev.search
                        ? {
                            ...prev,
                            search: undefined,
                            page: 1,
                          }
                        : prev,
                    );
                  }
                }}
                placeholder="Search name, email, phone, license, driver ID, or user ID"
                className="input-corporate rounded-full pr-8"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setQuery((prev) => ({
                      ...prev,
                      search: undefined,
                      page: 1,
                    }));
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <ClearOutlinedIcon sx={{ fontSize: 16 }} />
                </button>
              ) : null}
            </form>

            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              selectedLabel={
                driverStatusFilterOptions.find(
                  (option) => option.value === statusValue,
                )?.label ?? 'All statuses'
              }
              options={driverStatusFilterOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(value) => {
                setQuery((prev) => ({
                  ...prev,
                  status: value || undefined,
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
                driverSortOptions.find((option) => option.value === sortValue)
                  ?.label ?? 'Rating (Trips)'
              }
              options={driverSortOptions}
              onToggle={sortMenu.toggleMenu}
              onSelect={(value) => {
                const nextSort = value;
                const preferredSortOrder: Record<string, 'asc' | 'desc'> = {
                  created_at: 'desc',
                  name: 'asc',
                  app_version: 'desc',
                  performance: 'desc',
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
              selectedLabel={
                corporateFilterOptions.find(
                  (option) => option.value === corporateValue,
                )?.label ?? 'All drivers'
              }
              options={corporateFilterOptions}
              onToggle={corporateMenu.toggleMenu}
              onSelect={(value) => {
                setQuery((prev) => ({
                  ...prev,
                  isCorporateDriver:
                    value === '' ? undefined : value === 'true',
                  page: 1,
                }));
                corporateMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />

            <SelectorMenu
              menuRef={versionMenu.menuRef}
              isOpen={versionMenu.isOpen}
              selectedLabel={
                versionComplianceFilterOptions.find(
                  (option) => option.value === (query.versionStatus || 'all'),
                )?.label ?? 'All App Versions'
              }
              options={versionComplianceFilterOptions}
              onToggle={versionMenu.toggleMenu}
              onSelect={(value) => {
                setQuery((prev) => ({
                  ...prev,
                  versionStatus: value as 'all' | 'outdated' | 'up_to_date',
                  page: 1,
                }));
                versionMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />

            <SelectorMenu
              menuRef={platformMenu.menuRef}
              isOpen={platformMenu.isOpen}
              selectedLabel={
                platformFilterOptions.find(
                  (option) => option.value === (query.platform ?? ''),
                )?.label ?? 'All Platforms'
              }
              options={platformFilterOptions}
              onToggle={platformMenu.toggleMenu}
              onSelect={(value) => {
                setQuery((prev) => ({
                  ...prev,
                  platform: value || undefined,
                  page: 1,
                }));
                platformMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
        </DataCardHeader>

        {selectedDriverIds.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/90 dark:border-blue-700 dark:bg-blue-50/5 p-3 text-xs text-blue-900 shadow-sm backdrop-blur-sm max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0 max-sm:shadow-none max-sm:backdrop-blur-none">
            <div className="flex items-center gap-2">
              <span className="text-foreground">
                {selectedDriverIds.size} driver
                {selectedDriverIds.size === 1 ? '' : 's'} selected
              </span>
              <button
                type="button"
                className="text-xs text-blue-700 underline max-sm:min-h-11"
                onClick={() => setSelectedDriversById(new Map())}
              >
                Clear selection
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-green"
                onClick={() => {
                  setBulkSmsDrivers([...selectedDriversById.values()]);
                }}
              >
                Send Bulk App Update SMS ({selectedDriverIds.size})
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex h-44 items-center justify-center rounded-md border border-border bg-background max-sm:!rounded-none max-sm:border-x-0">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
          </div>
        ) : (
          <>
            <ResponsiveDataSurface
              id="table-drivers-directory"
              mobile={displayedDrivers.map((driver) => {
                const position = driverFinancialPosition(driver);
                const initials = driver.fullName
                  .split(' ')
                  .map((part) => part[0])
                  .join('');
                return (
                  <div
                    key={driver.id}
                    className="admin-mobile-data-card cursor-pointer"
                    tabIndex={0}
                    aria-label={`View ${driver.fullName}'s activity`}
                    onClick={(event) => {
                      if (
                        event.target instanceof Element &&
                        event.target.closest(
                          'button, a, input, select, textarea, label, [role="button"], [role="menu"]',
                        )
                      )
                        return;
                      setActivityDriver(driver);
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setActivityDriver(driver);
                      }
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <label className="-ml-3.5 flex min-h-11 min-w-11 shrink-0 items-center justify-center">
                        <InputControl
                          type="checkbox"
                          aria-label={`Select ${driver.fullName}`}
                          checked={selectedDriverIds.has(driver.id)}
                          onChange={(e) => {
                            setSelectedDriversById((current) => {
                              const next = new Map(current);
                              if (e.target.checked) next.set(driver.id, driver);
                              else next.delete(driver.id);
                              return next;
                            });
                          }}
                          className="h-4 w-4 rounded border-border text-primary"
                        />
                      </label>
                      {driver.profilePictureUrl ? (
                        <button
                          type="button"
                          className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full"
                          onClick={() =>
                            setProfilePicture({
                              url: driver.profilePictureUrl!,
                              name: driver.fullName,
                            })
                          }
                          aria-label={`View ${driver.fullName}'s profile picture`}
                        >
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="h-11 w-11 rounded-full object-cover"
                          />
                        </button>
                      ) : (
                        <Link
                          to={`/drivers/${driver.id}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted admin-text-caption"
                          aria-label={`View ${driver.fullName}`}
                        >
                          {initials}
                        </Link>
                      )}
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/drivers/${driver.id}`}
                          className={`-my-3.5 block break-words py-3.5 ${LINK_STYLE_1}`}
                        >
                          {driver.fullName}
                        </Link>
                        <ContactCell
                          email={driver.email}
                          phone={driver.phone}
                          primaryClassName="break-all admin-text-caption"
                          secondaryClassName="break-all admin-text-caption"
                          fallbackText="-"
                        />
                      </div>
                      {renderRowActions(driver)}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`badge ${driver.isActive ? getStatusBadge(driver.status) : 'badge-red'}`}
                      >
                        {driver.isActive
                          ? titleCase(driver.status)
                          : 'Inactive'}
                      </span>
                      {driver.isAccessRestricted ? (
                        <span
                          className="badge badge-red"
                          title={driver.restrictionReason || 'Restricted'}
                        >
                          🔒 Restricted
                        </span>
                      ) : (
                        <span className="badge badge-green">Unrestricted</span>
                      )}
                      <span
                        className={`badge ${driver.isCorporateDriver ? 'badge-blue' : 'badge-gray'}`}
                      >
                        {driver.isCorporateDriver ? 'Corporate' : 'Individual'}
                      </span>
                      <span className={`badge ${position.className}`}>
                        {position.label}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">App version</p>
                        <DriverPlatformValue
                          platform={driver.platform}
                          appVersion={driver.appVersion}
                          referenceVersion={currentDriverAppVersion}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          Rating (Trips)
                        </p>
                        <div className="inline-flex items-center gap-1 text-xs font-medium">
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            ★ {driver.rating.toFixed(2)}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                            {driver.totalTrips}
                          </span>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Earnings</p>
                        <p className="admin-mobile-stat-value font-medium">
                          {driver.totalEarnings != null
                            ? formatMK(driver.totalEarnings)
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface>
                  <StandardTable
                    sortMode="server"
                    sort={{
                      key: query.sortBy ?? 'performance',
                      direction:
                        query.sortOrder === 'asc' ? 'ascending' : 'descending',
                    }}
                    onSortChange={(next) =>
                      setQuery((current) => ({
                        ...current,
                        sortBy: next.key,
                        sortOrder:
                          next.direction === 'ascending' ? 'asc' : 'desc',
                        page: 1,
                      }))
                    }
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[40px] px-2 text-center">
                          <InputControl
                            type="checkbox"
                            aria-label="Select all drivers"
                            checked={
                              displayedDrivers.length > 0 &&
                              displayedDrivers.every((driver) =>
                                selectedDriverIds.has(driver.id),
                              )
                            }
                            onChange={(e) => {
                              setSelectedDriversById((current) => {
                                const next = new Map(current);
                                displayedDrivers.forEach((driver) => {
                                  if (e.target.checked)
                                    next.set(driver.id, driver);
                                  else next.delete(driver.id);
                                });
                                return next;
                              });
                            }}
                            className="h-4 w-4 rounded border-border text-primary"
                          />
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[200px] cursor-pointer select-none hover:text-foreground"
                          sortKey="name"
                        >
                          <span className="inline-flex items-center gap-1">
                            Driver
                            {/* <span className="text-[10px]">
                          {query.sortBy === 'name'
                            ? query.sortOrder === 'asc'
                              ? '▲'
                              : '▼'
                            : '↕'}
                        </span> */}
                          </span>
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[90px] text-left">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[120px] cursor-pointer select-none hover:text-foreground"
                          sortKey="app_version"
                        >
                          <span className="inline-flex items-center gap-1">
                            App Version
                            {/* <span className="text-[10px]">
                          {query.sortBy === 'app_version'
                            ? query.sortOrder === 'desc'
                              ? '▼'
                              : '▲'
                            : '↕'}
                        </span> */}
                          </span>
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[102px] text-left">
                          Access Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[90px] text-left cursor-pointer select-none">
                          Driver Type
                        </StandardHeadCell>
                        {/* <StandardHeadCell className="w-[54px]" sortKey="vehicles"> */}
                        {/* <span className="inline-flex items-center justify-end gap-1 w-full whitespace-nowrap"> */}
                        {/* Vehicles */}
                        {/* <span className="text-[10px]">
                          {query.sortBy === 'vehicles'
                            ? query.sortOrder === 'desc'
                              ? '▼'
                              : '▲'
                            : '↕'}
                        </span> */}
                        {/* </span> */}
                        {/* </StandardHeadCell> */}
                        <StandardHeadCell
                          className="w-[110px] text-right cursor-pointer select-none hover:text-foreground"
                          sortKey="performance"
                        >
                          <span className="inline-flex items-center justify-end gap-1 w-full">
                            Rating (Trips)
                            {/* <span className="text-[10px]">
                          {query.sortBy === 'performance' ||
                          query.sortBy === 'trips'
                            ? query.sortOrder === 'desc'
                              ? '▼'
                              : '▲'
                            : '↕'}
                        </span> */}
                          </span>
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="earnings"
                          className="w-[120px] text-right"
                        >
                          Earnings
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[132px] text-left">
                          Financial Position
                        </StandardHeadCell>
                        <StandardHeadCell className={TABLE_STYLE_ROW_ACTIONS}>
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {displayedDrivers.map((driver) => (
                        <LongPressTableRow
                          key={driver.id}
                          className="cursor-pointer hover:bg-muted/40"
                          tabIndex={0}
                          aria-label={`View ${driver.fullName}'s activity`}
                          onClick={(event) => {
                            if (
                              event.target instanceof Element &&
                              event.target.closest(
                                'button, a, input, select, textarea, label, [role="button"], [role="menu"]',
                              )
                            )
                              return;
                            setActivityDriver(driver);
                          }}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setActivityDriver(driver);
                            }
                          }}
                          onLongPress={() => setOpenActionsDriverId(driver.id)}
                        >
                          <td
                            className="w-[40px] px-2 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <InputControl
                              type="checkbox"
                              aria-label={`Select ${driver.fullName}`}
                              checked={selectedDriverIds.has(driver.id)}
                              onChange={(e) => {
                                setSelectedDriversById((current) => {
                                  const next = new Map(current);
                                  if (e.target.checked)
                                    next.set(driver.id, driver);
                                  else next.delete(driver.id);
                                  return next;
                                });
                              }}
                              className="h-4 w-4 rounded border-border text-primary"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-2">
                              {driver.profilePictureUrl ? (
                                <button
                                  type="button"
                                  className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full"
                                  onClick={() =>
                                    setProfilePicture({
                                      url: driver.profilePictureUrl!,
                                      name: driver.fullName,
                                    })
                                  }
                                  aria-label={`View ${driver.fullName}'s profile picture`}
                                >
                                  <img
                                    src={driver.profilePictureUrl}
                                    alt=""
                                    className="h-10 w-10 rounded-full object-cover"
                                  />
                                </button>
                              ) : (
                                <Link
                                  to={`/drivers/${driver.id}`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                                  aria-label={`View ${driver.fullName}`}
                                >
                                  <span className="text-xs font-medium text-muted-foreground hover:underline">
                                    {driver.fullName
                                      .split(' ')
                                      .map((part) => part[0])
                                      .join('')}
                                  </span>
                                </Link>
                              )}
                              <div className="min-w-0">
                                <Link
                                  to={`/drivers/${driver.id}`}
                                  className={`block truncate ${LINK_STYLE_1}`}
                                >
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
                          <td className="px-4 py-2 justify-items-end">
                            <span
                              className={`badge ${driver.isActive ? getStatusBadge(driver.status) : 'badge-red'}`}
                            >
                              {driver.isActive
                                ? titleCase(driver.status)
                                : 'Inactive'}
                            </span>
                          </td>
                          {/* App Version Cell */}
                          <td className="px-4 py-2">
                            <DriverPlatformValue
                              platform={driver.platform}
                              appVersion={driver.appVersion}
                              referenceVersion={currentDriverAppVersion}
                            />
                          </td>
                          {/* Access Status Cell */}
                          <td className="px-4 py-2">
                            {driver.isAccessRestricted ? (
                              <span
                                className="badge badge-red"
                                title={driver.restrictionReason || 'Restricted'}
                              >
                                🔒 Restricted
                              </span>
                            ) : (
                              <span className="badge badge-green">
                                Unrestricted
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 justify-items-end">
                            <span
                              className={`badge ${driver.isCorporateDriver ? 'badge-blue' : 'badge-gray'}`}
                            >
                              {driver.isCorporateDriver
                                ? 'Corporate'
                                : 'Individual'}
                            </span>
                          </td>
                          {/* Vehicle Count */}
                          {/* <td className="px-4 py-2 text-right text-xs text-foreground">
                        {driver.vehicleCount}
                      </td> */}
                          {/* Rating (Trips) */}
                          <td className="px-4 py-2 text-right text-xs">
                            <div className="inline-flex items-center justify-end gap-1 font-medium">
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                ★ {driver.rating.toFixed(2)}
                              </span>
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                                {driver.totalTrips}
                              </span>
                            </div>
                          </td>
                          {/* Total earnings */}
                          <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                            {driver.totalEarnings != null
                              ? formatMK(driver.totalEarnings)
                              : '—'}
                          </td>
                          <td className="px-4 py-2">
                            {(() => {
                              const position = driverFinancialPosition(driver);
                              return (
                                <span className={`badge ${position.className}`}>
                                  {position.label}
                                </span>
                              );
                            })()}
                          </td>
                          {/* Vehicle count */}
                          <td className="sticky-actions-cell px-4 py-2 text-right">
                            {renderRowActions(driver)}
                          </td>
                        </LongPressTableRow>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />

            {/* HNo drivers */}
            {displayedDrivers.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-10 text-center max-sm:!rounded-none max-sm:border-x-0 max-sm:px-0">
                <p className="text-sm font-medium text-foreground">
                  No drivers found
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Adjust filters or register a new driver.
                </p>
              </div>
            ) : null}

            {data ? (
              <DataPagination
                page={query.page ?? 1}
                totalPages={data.totalPages}
                canPrev={data.hasPreviousPage}
                canNext={data.hasNextPage}
                onPrev={() =>
                  setQuery((prev) => ({
                    ...prev,
                    page: Math.max((prev.page ?? 1) - 1, 1),
                  }))
                }
                onNext={() =>
                  setQuery((prev) => ({
                    ...prev,
                    page: (prev.page ?? 1) + 1,
                  }))
                }
                pageSize={query.pageSize ?? 10}
                onPageSizeChange={(size) =>
                  setQuery((prev) => ({
                    ...prev,
                    pageSize: size,
                    page: 1,
                  }))
                }
                pageSizeOptions={[10, 20, 50, 100]}
                totalCount={data.totalCount}
              />
            ) : null}
          </>
        )}
      </DataCard>
      {activityDriver && (
        <DriverActivityDrawer
          key={activityDriver.id}
          driverId={activityDriver.id}
          driverName={activityDriver.fullName}
          profilePictureUrl={activityDriver.profilePictureUrl}
          metric="activity"
          period="all"
          onClose={() => setActivityDriver(null)}
        />
      )}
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
      {suspendTarget && (
        <SuspendDriverDialog
          driverId={suspendTarget.id}
          driverName={suspendTarget.fullName}
          onClose={() => setSuspendTarget(null)}
        />
      )}
      {restrictTarget ? (
        <RestrictDriverAccessDialog
          driverId={restrictTarget.id}
          driverName={restrictTarget.fullName}
          phoneNumber={restrictTarget.phone}
          platform={restrictTarget.platform}
          currentAppVersion={restrictTarget.appVersion}
          requiredAppVersion={currentDriverAppVersion ?? undefined}
          isCurrentlyRestricted={restrictTarget.isAccessRestricted}
          existingReason={restrictTarget.restrictionReason}
          onClose={() => setRestrictTarget(null)}
          onSuccess={(msg) => setToastMsg(msg)}
        />
      ) : null}
      {smsTarget ? (
        <SendDriverUpdateSmsDialog
          driverId={smsTarget.id}
          driverName={smsTarget.fullName}
          phoneNumber={smsTarget.phone}
          platform={smsTarget.platform}
          currentAppVersion={smsTarget.appVersion}
          defaultTargetVersion={currentDriverAppVersion ?? undefined}
          onClose={() => setSmsTarget(null)}
          onSuccess={(msg) => setToastMsg(msg)}
        />
      ) : null}
      {bulkSmsDrivers ? (
        <SendDriverUpdateSmsDialog
          bulkDrivers={bulkSmsDrivers}
          driverOptions={displayedDrivers}
          defaultTargetVersion={currentDriverAppVersion ?? undefined}
          onClose={() => setBulkSmsDrivers(null)}
          onSuccess={(msg) => {
            setToastMsg(msg);
            setSelectedDriversById(new Map());
          }}
        />
      ) : null}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-[1500] flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-950/90 px-4 py-3 text-xs font-medium text-emerald-200 shadow-xl backdrop-blur-md max-sm:inset-x-0 max-sm:bottom-0 max-sm:right-0 max-sm:justify-between max-sm:!rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:px-gutter max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] max-sm:shadow-none">
          <span>✓ {toastMsg}</span>
          <button
            type="button"
            className="text-emerald-400 hover:text-white max-sm:min-h-11 max-sm:min-w-11"
            aria-label="Dismiss message"
            onClick={() => setToastMsg(null)}
          >
            ✕
          </button>
        </div>
      )}
      {statusActionError && (
        <div className="fixed bottom-5 right-5 z-[1500] flex items-center gap-2 rounded-xl border border-red-300 bg-red-950/90 px-4 py-3 text-xs font-medium text-red-200 shadow-xl backdrop-blur-md max-sm:inset-x-0 max-sm:bottom-0 max-sm:right-0 max-sm:justify-between max-sm:!rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:px-gutter max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] max-sm:shadow-none">
          <span>{statusActionError}</span>
          <button
            type="button"
            className="text-red-300 hover:text-white max-sm:min-h-11 max-sm:min-w-11"
            aria-label="Dismiss message"
            onClick={() => setStatusActionError(null)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

// function MetricCard({ label, value, note }: { icon: React.ReactNode; label: string; value: number; note: string }) {
//   return (
//     <div className="rounded-lg border border-border bg-white dark:bg-slate-950 p-4 shadow-sm">
//       <div className="mb-2 flex items-center gap-2 text-muted-foreground">
//         {/* {icon} */}
//         <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
//       </div>
//       <p className="text-lg font-medium text-foreground">{value}</p>
//       <p className="mt-1 text-xs text-muted-foreground">{note}</p>
//     </div>
//   );
// }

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

function DriverPlatformValue({
  platform,
  appVersion,
  referenceVersion,
}: {
  platform?: string;
  appVersion?: string;
  referenceVersion: string | null;
}) {
  const normPlatform = (platform || '').toLowerCase();
  const Icon =
    normPlatform.includes('ios') || normPlatform.includes('apple')
      ? AppleIcon
      : AndroidIcon;
  const platformLabel =
    normPlatform.includes('ios') || normPlatform.includes('apple')
      ? 'iOS'
      : 'Android';
  const isOutdated = referenceVersion
    ? isDriverVersionOutdated(appVersion, referenceVersion)
    : null;

  return (
    <div className="flex flex-col gap-0.5">
      <div className="inline-flex items-center gap-1.5 text-xs font-mono">
        {appVersion ? (
          <span
            className={`font-medium ${isOutdated ? 'text-red-600' : 'text-emerald-700'}`}
          >
            v{appVersion.replace(/^v/i, '')}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
        <Icon
          sx={{ fontSize: 16 }}
          className="text-muted-foreground"
          aria-label={platformLabel}
        />
      </div>
      {appVersion && referenceVersion ? (
        isOutdated ? (
          <span className="text-[10px] max-sm:text-[11px] font-medium text-red-600">
            Outdated (&lt; v{referenceVersion})
          </span>
        ) : (
          <span className="text-[10px] max-sm:text-[11px] font-medium text-emerald-600">
            Current
          </span>
        )
      ) : appVersion ? (
        <span className="text-[10px] max-sm:text-[11px] font-medium text-muted-foreground">
          Policy unavailable
        </span>
      ) : null}
    </div>
  );
}
