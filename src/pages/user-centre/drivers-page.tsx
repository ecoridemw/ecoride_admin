import { filterCombinations, unionPage } from '../../utils/filter-union';
import { ActiveContactDetails } from '../../components/active-contact-details';
import { SuspendDriverDialog } from '../../components/suspend-driver-dialog';
import { DriverActivityDrawer } from '../../components/driver-activity-drawer';
import { DriverLeaderboard } from '../../components/driver-leaderboard';
import HotspotHeatmap from '../../components/hotspot-heatmap';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { InputControl, SearchInputControl } from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import OnlinePredictionOutlinedIcon from '@mui/icons-material/OnlinePredictionOutlined';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import {
  activateDriver,
  sendDriverOffline,
  getDriverAppVersionPolicy,
  getDrivers,
  getStats,
  releaseStaleOnTripDriver,
  getUserFacingError,
} from '../../api';
import {
  BorderedPageSection,
  DataPagination,
  DataState,
  InlineNotice,
  StandardActionsCell,
  StandardActionsHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  type StatusPillTone,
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
import { SendCustomMessageDialog } from '../../components/send-custom-message-dialog';
import {
  deactivatedDriverCount,
  driverDirectoryLabels,
  otherViewHint,
  type DriverDirectoryView,
} from '../../utils/driver-directory';
import { createDriverUpdateMessageDraft } from '../../utils/driver-update-message-draft';
import { targetedDriverDisbursementCandidate } from '../../utils/targeted-driver-disbursement';
import type { MessageDraftState } from '../../utils/message-draft';
import { getActionError, RESULT_UNKNOWN } from '../../utils/answer-limit';
import { ActionSnackbar } from '../../components/action-snackbar';
import { useAuth } from '../../context/auth-context';
import { listStatus, phoneState } from './driver-detail/driver-detail-model';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useLateRefusal } from '../../hooks/use-late-refusal';
import type {
  DeviceIdentity,
  DriverFinancialPositionCandidate,
  DriverSummary,
  ListDriversQuery,
} from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMK } from '../../utils/formatters';
import { compareVersions, isDriverVersionOutdated } from '../../utils/version-utils';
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
}): { label: string; tone: StatusPillTone } {
  const status = driver.financialPositionStatus;
  if (status === 'payout_pending') {
    return {
      label: `Payout pending · ${formatMK(driver.pendingDisbursementAmount)}`,
      tone: 'warning',
    };
  }
  if (status === 'method_required') {
    return {
      label: 'Method required',
      tone: 'warning',
    };
  }
  if (status === 'payout_hold') {
    return { label: 'Payout hold', tone: 'danger' };
  }
  if (status === 'due') {
    return {
      label: `Due ${formatMK(driver.currentNetBalance)}`,
      tone: 'success',
    };
  }
  if (status === 'owing') {
    return {
      label: `Owing ${formatMK(Math.abs(driver.currentNetBalance))}`,
      tone: 'danger',
    };
  }
  return { label: 'Settled', tone: 'neutral' };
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
    <BorderedPageSection
      id={LIVE_OVERVIEW_ID}
      padding="none"
    >
      <div
        role="region"
        aria-label="Live map and driver leaderboard"
        className="-mx-gutter grid lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]"
      >
        <div className="flex min-w-0 flex-col border-b border-border lg:border-b-0 lg:border-r -mb-4">
          <HotspotHeatmap
            variant="compact"
            defaultZoom={12}
            className="flex-1"
          />
        </div>
        <DriverLeaderboard />
      </div>
    </BorderedPageSection>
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
  const isOperationsAdmin = isSuperAdmin || hasAdminTier(user, 'admin');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // The layout builds the page anew for every tab, so the tab hands the search over. It does not stand in
  // the address, because it can be a phone number or an email address.
  const location = useLocation();
  const handedOver = (location.state as { search?: string } | null)?.search;
  const [initialSearch] = useState(handedOver ?? '');
  // Read it once: back, forward or a reload must not bring an old search back.
  useEffect(() => {
    if (handedOver !== undefined)
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: null },
      );
  }, [handedOver, navigate, location.pathname, location.search]);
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
    search: initialSearch || undefined,
  });
  const [statuses, setStatuses] = useState<string[]>([]);
  const [corporate, setCorporate] = useState<string[]>([]);
  const [versions, setVersions] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState(initialSearch);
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
  const reportRefusal = useLateRefusal(smsTarget?.fullName ?? '');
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
  const [bulkUpdateDraft, setBulkUpdateDraft] = useState<MessageDraftState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [statusActionError, setStatusActionError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setStatuses([]);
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
      isRestricted: isRestrictedView
        ? true
        : isUnrestrictedView
          ? false
          : undefined,
      page: 1,
    }));
  }, [isActiveView, isFlaggedView, isRestrictedView, isUnrestrictedView]);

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

  const { page = 1, pageSize = 100 } = query;
  const version = versions.length === 1 ? currentDriverAppVersion : null;
  const localFilter =
    platforms.length > 0 ||
    !!version ||
    (isFlaggedView && statuses.length > 0) ||
    query.isRestricted !== undefined;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: adminQueryKeys.drivers.list({
      ...query,
      statuses,
      platforms,
      versions,
      version,
      isFlaggedView,
    }),
    queryFn: ({ signal }) =>
      unionPage({
        filters: filterCombinations({
          status: isFlaggedView ? ['flagged'] : statuses,
        }),
        page,
        pageSize,
        signal,
        fetchPage: (filter, page, pageSize) =>
          getDrivers({
            ...query,
            ...filter,
            page,
            pageSize: localFilter ? 200 : pageSize,
          }),
        items: (response) => response.drivers,
        total: (response) => response.totalCount,
        id: (driver) => driver.id,
        // The directory endpoint does not apply platform or version predicates.
        matches: localFilter
          ? (driver) =>
              (!isFlaggedView ||
                !statuses.length ||
                statuses.includes(driver.status)) &&
              (!platforms.length ||
                platforms.includes(normalizeDriverPlatform(driver.platform))) &&
              (!version ||
                isDriverVersionOutdated(driver.appVersion, version) ===
                  (versions[0] === 'outdated')) &&
              (query.isRestricted === undefined ||
                Boolean(driver.isAccessRestricted) === query.isRestricted)
          : undefined,
        compare: (a, b) => {
          const direction = query.sortOrder === 'asc' ? 1 : -1;
          switch (query.sortBy) {
            case 'name':
              return direction * a.fullName.localeCompare(b.fullName);
            case 'app_version':
              return (
                Number(!a.appVersion) - Number(!b.appVersion) ||
                direction * compareVersions(a.appVersion, b.appVersion)
              );
            case 'vehicles':
              return direction * (a.vehicleCount - b.vehicleCount);
            case 'trips':
              return direction * (a.totalTrips - b.totalTrips);
            case 'performance':
              return (
                direction *
                (Math.round(a.rating * 100) * a.totalTrips -
                  Math.round(b.rating * 100) * b.totalTrips)
              );
            default:
              return direction * a.createdAt.localeCompare(b.createdAt);
          }
        },
        merge: (first, drivers, totalCount) => ({
          ...first,
          drivers,
          totalCount,
          page,
          pageSize,
          totalPages: Math.ceil(totalCount / pageSize),
          hasNextPage: page * pageSize < totalCount,
          hasPreviousPage: page > 1,
        }),
      }),
    refetchInterval: localFilter
      ? adminPollingTiers.slow
      : adminPollingTiers.frequent,
  });

  // Only when the tab alone hides the driver: another filter could be the reason too.
  const searchIsEmpty =
    !!query.search &&
    query.search === searchInput.trim() &&
    data?.totalCount === 0 &&
    [statuses, corporate, versions, platforms].every(
      (filter) => filter.length === 0,
    );
  const otherViews = useQuery({
    queryKey: adminQueryKeys.drivers.list({
      search: query.search,
      everyView: true,
    }),
    queryFn: () => getDrivers({ search: query.search, page: 1, pageSize: 200 }),
    enabled: searchIsEmpty,
  });
  const searchHint = searchIsEmpty
    ? otherViewHint(otherViews.data?.drivers ?? [], view)
    : undefined;
  // While somebody types, or the second answer is open, we cannot say yet what to do next.
  const adviceIsOpen =
    searchInput.trim() !== (query.search ?? '') || otherViews.isLoading;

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
    onMutate: () => {
      setToastMsg(null);
      setStatusActionError(null);
    },
    onError: (error) =>
      setStatusActionError(
        getActionError(error, 'Could not activate this driver. Try again.'),
      ),
    onSettled: () => {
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
        getUserFacingError(
          mutationError,
          'Could not return this driver Online. Try again.',
        ),
      );
    },
  });

  const activeDriversCount =
    stats?.activeDrivers ?? (isActiveView ? data?.totalCount : undefined);
  const deactivatedDriversCount = stats
    ? deactivatedDriverCount(stats)
    : !isActiveView && !isFlaggedView
      ? data?.totalCount
      : undefined;
  const flaggedAccountsCount =
    stats?.flaggedDriversCount ??
    (stats?.pendingKycCount ?? 0) + (stats?.expiringLicensesCount ?? 0);

  const tabs: ScrollableTabNavItem<DriverDirectoryView>[] = [
    {
      value: 'active',
      label: driverDirectoryLabels.active,
      count: activeDriversCount,
    },
    {
      value: 'deactivated',
      label: driverDirectoryLabels.deactivated,
      count: deactivatedDriversCount,
    },
    {
      value: 'flagged',
      label: driverDirectoryLabels.flagged,
      count: flaggedAccountsCount,
    },
    { value: 'restricted', label: driverDirectoryLabels.restricted },
    {
      value: 'unrestricted',
      label: driverDirectoryLabels.unrestricted,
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

    return list;
  }, [data?.drivers, searchInput, query.search]);
  const sortValue = query.sortBy ?? 'performance';
  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery((prev) => ({
      ...prev,
      search: searchInput.trim() || undefined,
      page: 1,
    }));
  };

  const openDisbursement = (driver: DriverSummary) => {
    setDisbursementDriver(
      targetedDriverDisbursementCandidate(driver, driver.payoutMethodRequired),
    );
  };

  if (error) {
    return (
      <DataState
        kind="error"
        message="Failed to load drivers."
        onRetry={() => void refetch()}
      />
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
        ...(isOperationsAdmin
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
            setSearchParams(next, {
              replace: true,
              state: { search: searchInput.trim() },
            });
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
              className="btn-secondary"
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
              className="btn-green"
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
        <InlineNotice tone="warning">
          Driver app-version policy is unavailable. Version compliance labels
          and filters are paused until it reloads.
        </InlineNotice>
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
            <form onSubmit={onSearch}>
              <SearchInputControl
                value={searchInput}
                onValueChange={(nextValue) => {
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
              />
            </form>

            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              multiple
              allValue=""
              selectedValue={statuses}
              options={driverStatusFilterOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(value) => {
                setStatuses(value);
                setQuery((prev) => ({
                  ...prev,
                  page: 1,
                }));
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
              multiple
              allValue=""
              selectedValue={corporate}
              options={corporateFilterOptions}
              onToggle={corporateMenu.toggleMenu}
              onSelect={(value) => {
                setCorporate(value);
                setQuery((prev) => ({
                  ...prev,
                  isCorporateDriver: value.length === 1 ? value[0] === 'true' : undefined,
                  page: 1,
                }));
              }}
              wrapperClassName="w-full"
            />

            <SelectorMenu
              menuRef={versionMenu.menuRef}
              isOpen={versionMenu.isOpen}
              multiple
              selectedValue={versions}
              options={versionComplianceFilterOptions}
              onToggle={versionMenu.toggleMenu}
              onSelect={(value) => {
                setVersions(value);
                setQuery((prev) => ({
                  ...prev,
                  page: 1,
                }));
              }}
              wrapperClassName="w-full"
            />

            <SelectorMenu
              menuRef={platformMenu.menuRef}
              isOpen={platformMenu.isOpen}
              multiple
              allValue=""
              selectedValue={platforms}
              options={platformFilterOptions}
              onToggle={platformMenu.toggleMenu}
              onSelect={(value) => {
                setPlatforms(value);
                setQuery((prev) => ({
                  ...prev,
                  page: 1,
                }));
              }}
              wrapperClassName="w-full"
            />
          </div>
        </DataCardHeader>

        {selectedDriverIds.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-foreground">
                {selectedDriverIds.size} driver
                {selectedDriverIds.size === 1 ? '' : 's'} selected
              </span>
              <button
                type="button"
                className={`${LINK_STYLE_1} max-sm:min-h-11`}
                onClick={() => setSelectedDriversById(new Map())}
              >
                Clear selection
              </button>
            </div>
            {isOperationsAdmin ? (
              <button
                type="button"
                className="btn-green"
                onClick={() =>
                  setBulkUpdateDraft(
                    createDriverUpdateMessageDraft(
                      [...selectedDriversById.values()].map(
                        (driver) => driver.userId,
                      ),
                      currentDriverAppVersion,
                    ),
                  )
                }
              >
                Send bulk app update email or push
              </button>
            ) : null}
          </div>
        )}

        {isLoading ? (
          <DataState
            kind="loading"
            label="Loading drivers"
          />
        ) : (
          <>
            <ResponsiveDataSurface
              id="table-drivers-directory"
              mobile={displayedDrivers.map((driver) => {
                const position = driverFinancialPosition(driver);
                const phone = phoneState(driver);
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
                        <ActiveContactDetails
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
                      <StatusPill status={listStatus(driver)} />
                      <StatusPill tone={phone.tone}>
                        Phone: {phone.label}
                      </StatusPill>
                      {driver.isAccessRestricted ? (
                        <span title={driver.restrictionReason || 'Restricted'}>
                          <StatusPill tone="danger">🔒 Restricted</StatusPill>
                        </span>
                      ) : (
                        <StatusPill tone="success">Unrestricted</StatusPill>
                      )}
                      <StatusPill tone={driver.isCorporateDriver ? 'info' : 'neutral'}>
                        {driver.isCorporateDriver ? 'Corporate' : 'Individual'}
                      </StatusPill>
                      <StatusPill tone={position.tone}>
                        {position.label}
                      </StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">App version</p>
                        <DriverPlatformValue
                          platform={driver.platform}
                          appVersion={driver.appVersion}
                          referenceVersion={currentDriverAppVersion}
                          deviceIdentity={driver.deviceIdentity}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          Rating (Trips)
                        </p>
                        <div className="inline-flex items-center gap-1 text-xs font-medium">
                          <StatusPill tone="warning">
                            ★ {driver.rating.toFixed(2)}
                          </StatusPill>
                          <StatusPill tone="neutral">
                            {driver.totalTrips}
                          </StatusPill>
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
                          className="w-[162px] cursor-pointer select-none hover:text-foreground"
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
                        <StandardHeadCell className="w-[136px] text-left">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px] text-left">
                          Phone
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[112px] cursor-pointer select-none hover:text-foreground"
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
                        <StandardHeadCell className="w-[126px] text-left">
                          Access Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[112px] text-left cursor-pointer select-none">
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
                          className="w-[132px] cursor-pointer select-none hover:text-foreground"
                          numeric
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
                          className="w-[124px]"
                          numeric
                        >
                          Earnings
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[110px] text-left">
                          Financial Position
                        </StandardHeadCell>
                        <StandardActionsHead />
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
                                  title={driver.fullName}
                                  className={`block truncate ${LINK_STYLE_1}`}
                                >
                                  {driver.fullName}
                                </Link>
                                <ActiveContactDetails
                                  email={driver.email}
                                  phone={driver.phone}
                                  primaryClassName="truncate text-xs text-muted-foreground"
                                  secondaryClassName="truncate text-xs text-muted-foreground"
                                  fallbackText="-"
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill status={listStatus(driver)} />
                          </td>
                          <td className="px-4 py-2">
                            {(() => {
                              const phone = phoneState(driver);
                              return (
                                <StatusPill tone={phone.tone}>
                                  {phone.label}
                                </StatusPill>
                              );
                            })()}
                          </td>
                          {/* App Version Cell */}
                          <td className="px-4 py-2">
                            <DriverPlatformValue
                              platform={driver.platform}
                              appVersion={driver.appVersion}
                              referenceVersion={currentDriverAppVersion}
                              deviceIdentity={driver.deviceIdentity}
                            />
                          </td>
                          {/* Access Status Cell */}
                          <td className="px-4 py-2">
                            {driver.isAccessRestricted ? (
                              <span
                                title={driver.restrictionReason || 'Restricted'}
                              >
                                <StatusPill tone="danger">
                                  🔒 Restricted
                                </StatusPill>
                              </span>
                            ) : (
                              <StatusPill tone="success">
                                Unrestricted
                              </StatusPill>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill
                              tone={driver.isCorporateDriver ? 'info' : 'neutral'}
                            >
                              {driver.isCorporateDriver
                                ? 'Corporate'
                                : 'Individual'}
                            </StatusPill>
                          </td>
                          {/* Vehicle Count */}
                          {/* <td className="px-4 py-2 text-right text-xs text-foreground">
                        {driver.vehicleCount}
                      </td> */}
                          {/* Rating (Trips) */}
                          <td
                            className={`whitespace-nowrap px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                          >
                            <div className="inline-flex items-center justify-end gap-1 font-medium">
                              <StatusPill tone="warning">
                                ★ {driver.rating.toFixed(2)}
                              </StatusPill>
                              <StatusPill tone="neutral">
                                {driver.totalTrips}
                              </StatusPill>
                            </div>
                          </td>
                          {/* Total earnings */}
                          <td
                            className={`whitespace-nowrap px-4 py-2 text-xs font-medium text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {driver.totalEarnings != null
                              ? formatMK(driver.totalEarnings)
                              : '—'}
                          </td>
                          <td className="px-4 py-2">
                            {(() => {
                              const position = driverFinancialPosition(driver);
                              return (
                                <StatusPill tone={position.tone}>
                                  {position.label}
                                </StatusPill>
                              );
                            })()}
                          </td>
                          {/* Vehicle count */}
                          <StandardActionsCell>
                            {renderRowActions(driver)}
                          </StandardActionsCell>
                        </LongPressTableRow>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />

            {/* HNo drivers */}
            {displayedDrivers.length === 0 ? (
              <DataState
                kind="empty"
                title="No drivers found"
                description={
                  adviceIsOpen
                    ? undefined
                    : (searchHint ?? 'Adjust filters or register a new driver.')
                }
              />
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
          onSmsProblem={(message) => void dialog.alert(message)}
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
          onRefused={(reason) => reportRefusal('Update SMS to', reason)}
          onSuccess={(msg) => setToastMsg(msg)}
        />
      ) : null}
      {bulkUpdateDraft ? (
        <SendCustomMessageDialog
          initialState={bulkUpdateDraft}
          allowSms={false}
          onClose={() => setBulkUpdateDraft(null)}
          onSuccess={(message) => {
            setToastMsg(message);
            setSelectedDriversById(new Map());
          }}
        />
      ) : null}
      {toastMsg && (
        <ActionSnackbar
          tone="success"
          title={toastMsg}
          description="The driver list has been updated."
          onDismiss={() => setToastMsg(null)}
        />
      )}
      {statusActionError && (
        <ActionSnackbar
          tone="error"
          title={
            statusActionError === RESULT_UNKNOWN
              ? 'Driver action not confirmed'
              : 'Driver action failed'
          }
          description={statusActionError}
          onDismiss={() => setStatusActionError(null)}
        />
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

function DriverPlatformValue({
  platform,
  appVersion,
  referenceVersion,
  deviceIdentity,
}: {
  platform?: string;
  appVersion?: string;
  referenceVersion: string | null;
  deviceIdentity?: DeviceIdentity | null;
}) {
  const deviceName = deviceIdentity?.displayName ?? null;
  const rawModel =
    deviceIdentity?.nameSource === 'catalogue' &&
    deviceIdentity.rawModel &&
    deviceIdentity.rawModel !== deviceName
      ? deviceIdentity.rawModel
      : null;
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
            className={`font-medium ${isOutdated ? 'text-[color:var(--status-danger-fg)]' : 'text-[color:var(--status-success-fg)]'}`}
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
          <span className="text-xs font-medium text-[color:var(--status-danger-fg)]">
            Outdated (&lt; v{referenceVersion})
          </span>
        ) : (
          <span className="text-xs font-medium text-[color:var(--status-success-fg)]">
            Current
          </span>
        )
      ) : appVersion ? (
        <span className="text-xs font-medium text-muted-foreground">
          Policy unavailable
        </span>
      ) : null}
      {deviceName ? (
        <span
          className="text-xs text-muted-foreground [overflow-wrap:anywhere]"
          title={rawModel ?? undefined}
        >
          {deviceName}
        </span>
      ) : null}
    </div>
  );
}
