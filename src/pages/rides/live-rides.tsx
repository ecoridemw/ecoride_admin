import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { queryOptions, useQuery } from '@tanstack/react-query';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Refresh from '@mui/icons-material/Refresh';
import { getLiveRides, type AdminLiveRide } from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  ResponsiveDataSurface,
  SearchInputControl,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import DriverTrackingMap from '../../components/maps/driver-tracking-map';
import type { SelectorMenuOption } from '../../components/selector-menu';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';
import { isCorporatePortal } from '../../config/portal-scope';
import { useAuth } from '../../context/auth-context';
import { useAdminDriverTracking } from '../../hooks/use-admin-driver-tracking';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { hasAnyAdminTier } from '../../utils/admin-access';
import {
  formatLocationAge,
  isValidUuid,
  trackingFixState,
  trackingSourceLabel,
} from '../../utils/admin-driver-tracking';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../utils/admin-query';
import {
  formatDate,
  formatRideType,
  formatStatus,
} from '../../utils/formatters';
import {
  getRideStatusPresentation,
  RIDE_LIVE_STATUSES,
  rideStatusFilterOptions,
} from '../../utils/ride-status';
import {
  filterPage,
  isLiveRide,
  liveParams,
  matchesSnapshot,
  selectedRide,
  type Selection,
} from './live-rides-model';

export const LIVE_RIDES_PAGE_SIZE = 20;
export function liveRidesOptions(
  page: number,
  pageSize: number,
  status: string,
) {
  const params = liveParams(page, pageSize, status);
  return queryOptions({
    queryKey: [...adminQueryKeys.dashboard.liveRides, params],
    queryFn: () => getLiveRides(params),
    retry: shouldRetryAdminQuery,
    staleTime: 0,
    refetchInterval: adminPollingTiers.realtime,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
}
const statuses = [
  { value: '', label: 'All ride statuses' },
  ...rideStatusFilterOptions.filter((item) =>
    item.value.split(',').every((status) => RIDE_LIVE_STATUSES.has(status)),
  ),
];
const cell = 'px-4 py-2.5 text-xs';
const muted = 'mt-1 text-xs text-muted-foreground';

function Route({ ride }: { ride: AdminLiveRide }) {
  return (
    <span className="inline-flex items-center gap-2">
      {ride.pickupLabel || ride.pickupAddress}
      <ArrowForward
        className="text-muted-foreground"
        sx={{ fontSize: 14 }}
      />
      {ride.destinationLabel || ride.destinationAddress}
    </span>
  );
}

function Tracking({
  selection,
  onMismatch,
}: {
  selection: Selection;
  onMismatch: () => void;
}) {
  const tracking = useAdminDriverTracking(selection.driverId);
  const [follow, setFollow] = useState(true);
  const [overview, setOverview] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [verified, setVerified] = useState(false);
  const manual = useCallback(() => setFollow(false), []);
  // A driver's cached snapshot may belong to an earlier assignment. Require a new read on selection.
  const initialResync = useRef(tracking.resync);
  useEffect(() => {
    let active = true;
    void initialResync.current().then(() => {
      if (active) setVerified(true);
    });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  const snapshot = tracking.snapshot;
  const mismatch =
    verified &&
    !tracking.error &&
    !!snapshot &&
    !matchesSnapshot(selection, snapshot);
  useEffect(() => {
    if (mismatch) onMismatch();
  }, [mismatch, onMismatch]);
  if (!verified || tracking.isLoading || mismatch)
    return (
      // Reserve the map and controls while the phone scrolls to this selection.
      <div className="min-h-[34rem] xl:min-h-0">
        <DataState
          kind="loading"
          label="Checking driver assignment…"
        />
      </div>
    );
  if (tracking.error || !snapshot)
    return (
      <DataState
        kind="error"
        message="Driver tracking is unavailable."
        onRetry={() => void tracking.resync()}
      />
    );
  const fix = trackingFixState(snapshot.location, now);
  const gps = {
    recent: 'Recent GPS',
    stale: 'GPS stale',
    recorded: 'Recorded GPS',
    unknown: 'GPS age unknown',
    missing: 'No GPS fix',
  }[fix];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="admin-text-section">{snapshot.driver.displayName}</h2>
        <StatusPill
          tone={
            fix === 'recent'
              ? 'success'
              : fix === 'recorded'
                ? 'info'
                : 'warning'
          }
        >
          {gps}
        </StatusPill>
        {snapshot.location && (
          <span className="text-xs text-muted-foreground">
            {formatLocationAge(snapshot.location.timestamp, now)}
          </span>
        )}
        <Link
          className={LINK_STYLE_1 + ' ml-auto text-xs'}
          to={'/drivers/' + selection.driverId + '/live-tracking'}
        >
          Open full tracking
        </Link>
      </div>
      {snapshot.activeRide && (
        <div className="flex items-center gap-2 text-xs">
          {snapshot.activeRide.pickupLabel}
          <ArrowForward
            className="text-muted-foreground"
            sx={{ fontSize: 14 }}
          />
          {snapshot.activeRide.destinationLabel}
        </div>
      )}
      <div className="relative h-[320px] border border-border">
        <DriverTrackingMap
          snapshot={snapshot}
          breadcrumbs={tracking.breadcrumbs}
          followDriver={follow}
          overviewRequest={overview}
          onManualMapInteraction={manual}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <StatusPill
          tone="neutral"
          className="gap-1.5"
        >
          <span
            className={
              'admin-tracking-connection-dot admin-tracking-connection-dot--' +
              tracking.connectionStatus
            }
            aria-hidden="true"
          />
          {tracking.connectionStatus === 'live'
            ? 'Connected'
            : formatStatus(tracking.connectionStatus)}
        </StatusPill>
        {snapshot.location
          ? trackingSourceLabel(snapshot.location)
          : 'Waiting for GPS'}
      </div>
      {tracking.subscriptionError && (
        <InlineNotice tone="warning">{tracking.subscriptionError}</InlineNotice>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-green text-xs"
          onClick={() => {
            setFollow(false);
            setOverview((value) => value + 1);
          }}
        >
          {snapshot.activeRide?.routePolyline ? 'Show route' : 'Trip locations'}
        </button>
        <button
          type="button"
          className={follow ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
          aria-pressed={follow}
          onClick={() => setFollow((value) => !value)}
        >
          {follow ? 'Following driver' : 'Follow driver'}
        </button>
        <button
          type="button"
          className="btn-secondary text-xs"
          disabled={tracking.isRefetching}
          onClick={() => void tracking.resync()}
        >
          {tracking.isRefetching ? 'Resyncing…' : 'Resync'}
        </button>
      </div>
    </div>
  );
}

function RideList({
  rides,
  refresh,
  visible,
}: {
  rides: AdminLiveRide[];
  refresh: () => void;
  visible: boolean;
}) {
  const [selection, select] = useState<Selection | null>(null);
  const [changed, setChanged] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const selected = selectedRide(rides, selection, visible);
  const mismatch = useCallback(() => {
    select(null);
    setChanged(true);
  }, []);
  useEffect(() => {
    if (visible && selection && !selected) mismatch();
  }, [selection, selected, mismatch, visible]);
  useEffect(() => {
    if (selection && window.matchMedia('(max-width: 1279px)').matches)
      panel.current?.scrollIntoView({ block: 'start' });
  }, [selection]);
  function row(ride: AdminLiveRide, mobile: boolean) {
    const { label, tone } = getRideStatusPresentation(ride.status);
    const status = <StatusPill tone={tone}>{label}</StatusPill>;
    const rider = (
      <>
        <Link
          className={LINK_STYLE_1}
          to={'/riders?riderId=' + encodeURIComponent(ride.riderId)}
        >
          {ride.riderName}
        </Link>
        <div className={muted}>{formatRideType(ride.rideType)}</div>
      </>
    );
    const driver = ride.driverId ? (
      <Link
        className={LINK_STYLE_1}
        to={'/drivers/' + encodeURIComponent(ride.driverId)}
      >
        {ride.driverName || 'Driver'}
      </Link>
    ) : (
      'Unassigned'
    );
    const active = selected === ride;
    const trackable = ride.driverId && isValidUuid(ride.driverId);
    const open = () => {
      if (trackable && ride.driverId) {
        setChanged(false);
        select({ id: ride.id, driverId: ride.driverId });
      }
    };
    const button = (
      <button
        type="button"
        disabled={!trackable}
        className="admin-touch-target inline-flex items-center justify-center"
        aria-pressed={active}
        aria-label={'Track ride for ' + ride.riderName}
        onClick={open}
      >
        <ChevronRight sx={{ fontSize: 18 }} />
      </button>
    );
    if (mobile)
      return (
        <div
          className={
            'admin-mobile-data-card ' + (active ? 'bg-teal-600/10' : '')
          }
          key={ride.id}
        >
          <div className="flex items-center justify-between">
            <div>{rider}</div>
            {status}
          </div>
          <div className="flex items-center justify-between text-xs">
            {driver}
            {button}
          </div>
          <button
            type="button"
            disabled={!trackable}
            className="admin-touch-target w-full text-left text-xs"
            onClick={open}
          >
            <Route ride={ride} />
          </button>
        </div>
      );
    return (
      <tr
        key={ride.id}
        className={
          (trackable ? 'cursor-pointer ' : '') +
          (active ? 'bg-teal-600/10' : '')
        }
        onClick={(event) => {
          if (!(event.target as Element).closest('button,a')) open();
        }}
      >
        <td className={cell}>{status}</td>
        <td className={cell}>{rider}</td>
        <td className={cell}>{driver}</td>
        <td className={cell}>
          <Route ride={ride} />
        </td>
        <td className={cell + ' text-right text-muted-foreground'}>{button}</td>
      </tr>
    );
  }
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.48fr)_minmax(0,1fr)]">
      <ResponsiveDataSurface
        className="min-w-0"
        mobile={rides.map((ride) => row(ride, true))}
        desktop={
          <TableSurface>
            <StandardTable className="w-full table-fixed text-xs">
              <StandardTableHead>
                <tr>
                  {['Status', 'Rider', 'Driver', 'Route', ''].map(
                    (label, index) => (
                      <StandardHeadCell
                        key={label}
                        sortable={!!label}
                        className={
                          [
                            'w-[19%]',
                            'w-[20%]',
                            'w-[20%]',
                            'w-[35%]',
                            'w-[6%]',
                          ][index]
                        }
                      >
                        {label}
                      </StandardHeadCell>
                    ),
                  )}
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {rides.map((ride) => row(ride, false))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      <section
        ref={panel}
        aria-label="Selected ride tracking"
        className="min-w-0 xl:border-l xl:border-border xl:pl-5"
      >
        {selected && selection ? (
          <Tracking
            key={selection.id + selection.driverId}
            selection={selection}
            onMismatch={mismatch}
          />
        ) : changed ? (
          <DataState
            kind="empty"
            title="This ride or its driver has changed"
            description="Refresh the list and select a live ride."
            action={
              <button
                type="button"
                className="btn-secondary"
                onClick={refresh}
              >
                Refresh
              </button>
            }
          />
        ) : (
          <DataState
            kind="empty"
            title="Select a ride to track its driver"
          />
        )}
      </section>
    </div>
  );
}

type Props = {
  cityOptions: SelectorMenuOption[];
  onCount: (count: number | undefined) => void;
};
export function LiveRides(props: Props) {
  const { user } = useAuth();
  const [visible, setVisible] = useState(
    () => document.visibilityState === 'visible',
  );
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  if (isCorporatePortal || !hasAnyAdminTier(user, ['admin', 'super_admin']))
    return null;
  return (
    <LivePage
      {...props}
      visible={visible}
    />
  );
}

function LivePage({ cityOptions, visible, onCount }: Props & { visible: boolean }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(LIVE_RIDES_PAGE_SIZE);
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [search, setSearch] = useState('');
  const statusMenu = useDropdownMenu();
  const cityMenu = useDropdownMenu();
  const query = useQuery({
    ...liveRidesOptions(page, pageSize, status),
    enabled: visible,
  });
  const { data, isError, isFetching } = query;
  const total = visible && !isError && !status ? data?.totalCount : undefined;
  useEffect(() => {
    onCount(total);
    return () => onCount(undefined);
  }, [onCount, total]);
  const lastPage = Math.max(1, data?.totalPages ?? page);
  if (page > lastPage) setPage(lastPage);
  const refresh = () => void query.refetch();
  const rides = filterPage(
    (data?.rides ?? []).filter(isLiveRide),
    city,
    search,
  );
  const multiple = lastPage > 1;
  const count = (...values: string[]) =>
    rides.filter((ride) => values.includes(ride.status.toLowerCase())).length;
  const note = (text: string) => (multiple ? 'On this page' : text);
  return (
    <>
      {data && !isError && (
        <MetricsGrid>
          <MetricCard
            value={data.totalCount}
            label="Live rides"
            note={
              city || search
                ? 'Before city and search filters'
                : status
                  ? 'Matching status across all pages'
                  : 'Across all pages'
            }
          />
          <MetricCard
            value={count('accepted', 'driver_en_route', 'driver_arriving')}
            label="Accepted or en route"
            note={note('Heading to pickup')}
          />
          <MetricCard
            value={count('driver_arrived')}
            label="Driver arrived"
            note={note('Waiting at pickup')}
          />
          <MetricCard
            value={count('in_progress')}
            label="In progress"
            note={note('Heading to destination')}
          />
        </MetricsGrid>
      )}
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-[194px]">
              <SelectorMenu
                {...statusMenu}
                ariaLabel="Filter by ride status"
                selectedValue={status}
                selectedLabel={
                  statuses.find((item) => item.value === status)?.label ??
                  'All ride statuses'
                }
                options={statuses}
                onToggle={statusMenu.toggleMenu}
                onSelect={(value) => {
                  setPage(1);
                  setStatus(value);
                  statusMenu.closeMenu();
                }}
              />
            </div>
            <div className="w-full sm:w-[176px]">
              <SelectorMenu
                {...cityMenu}
                ariaLabel="Filter by city"
                selectedValue={city}
                selectedLabel={city || 'All cities'}
                options={cityOptions}
                menuClassName="max-h-72 overflow-y-auto"
                showDescriptions
                onToggle={cityMenu.toggleMenu}
                onSelect={(value) => {
                  setCity(value);
                  cityMenu.closeMenu();
                }}
              />
            </div>
            <SearchInputControl
              wrapperClassName="min-w-[210px] flex-1"
              placeholder="Search rider, driver or ride ID"
              value={search}
              onValueChange={setSearch}
            />
            <button
              type="button"
              className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground"
              onClick={() => {
                setStatus('');
                setCity('');
                setSearch('');
                setPage(1);
              }}
            >
              Reset
            </button>
            <div className="sm:ml-4 flex items-center gap-3 text-xs text-muted-foreground">
              {data && !isError && (
                <>
                  <StatusPill status="live">
                    <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
                    Live
                  </StatusPill>
                  Updated{' '}
                  {formatDate(new Date(query.dataUpdatedAt).toISOString())
                    .split(', ')
                    .pop()}{' '}
                  · Every 15s
                </>
              )}
              <button
                type="button"
                className="btn-secondary"
                aria-label="Refresh"
                disabled={isFetching}
                onClick={refresh}
              >
                <Refresh sx={{ fontSize: 16 }} />
              </button>
            </div>
          </div>
        </DataCardHeader>
        {isError ? (
          <DataState
            kind="error"
            message="Failed to load live rides."
            onRetry={refresh}
          />
        ) : data ? (
          <>
            {multiple && (
              <p className="mb-3 text-xs text-muted-foreground">
                City and search filters apply to this page only.
              </p>
            )}
            {rides.length ? (
              <RideList
                visible={visible}
                key={[page, pageSize, status].join('-')}
                rides={rides}
                refresh={refresh}
              />
            ) : (
              <DataState
                kind="empty"
                title={
                  multiple
                    ? 'No matching live rides on this page'
                    : 'No matching live rides'
                }
              />
            )}
            {data.totalCount > 0 && (
              <DataPagination
                page={page}
                totalPages={lastPage}
                canPrev={page > 1}
                canNext={page < lastPage}
                onPrev={() => setPage(page - 1)}
                onNext={() => setPage(page + 1)}
                pageSize={pageSize}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                totalCount={data.totalCount}
              />
            )}
          </>
        ) : (
          <DataState
            kind="loading"
            label="Loading live rides"
          />
        )}
      </DataCard>
    </>
  );
}
