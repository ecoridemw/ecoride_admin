import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getRideActivity, getRiderAccountHistory } from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { SearchInputControl } from './form-controls';
import { ScrollableTabNav } from './scrollable-tab-nav';
import { SelectorMenu } from './selector-menu';
import { RideRatingDetails } from './ride-audit-timeline';
import { RouteSnapshotImage } from './route-snapshot-image';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
} from './data-page-primitives';
import { DataState } from './data-state';
import { LINK_STYLE_1 } from './shared-classes-2';
import { StatusPill } from './status-pill';
import { ResponsiveDataSurface } from './responsive-data-surface';

const statusOptions = [
  { value: 'all', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'matching', label: 'Matching' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'driver_arriving', label: 'Driver en route' },
  { value: 'driver_arrived', label: 'Driver arrived' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

type Intent = 'all' | 'estimate' | 'ride';

export function RiderActivityTabs({ riderId }: { riderId: string }) {
  const [tab, setTab] = useState<'rides' | 'account'>('rides');
  const [intent, setIntent] = useState<Intent>('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [ridePage, setRidePage] = useState(1);
  const [accountPage, setAccountPage] = useState(1);
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);
  const intentMenu = useDropdownMenu();
  const statusMenu = useDropdownMenu();
  const rideQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'rider-panel',
      riderId,
      intent,
      status,
      search,
      ridePage,
    ],
    queryFn: ({ signal }) =>
      getRideActivity(
        {
          riderId,
          activityType: intent,
          status: intent === 'estimate' ? 'all' : status,
          search: search.trim(),
          page: ridePage,
          pageSize: 20,
          scope: 'all',
        },
        signal,
      ),
    enabled: tab === 'rides',
  });
  const accountQuery = useQuery({
    queryKey: ['riderAccountActions', riderId, accountPage],
    queryFn: ({ signal }) =>
      getRiderAccountHistory(riderId, accountPage, 20, signal),
    enabled: tab === 'account',
  });

  return (
    <div className="px-4 pb-6 sm:px-5">
      <ScrollableTabNav
        ariaLabel="Rider activity"
        activeValue={tab}
        items={[
          { value: 'rides', label: 'Ride History' },
          { value: 'account', label: 'Account Actions' },
        ]}
        onChange={setTab}
      />
      {tab === 'rides' ? (
        <section
          aria-label="Ride history"
          className="mt-4"
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <SelectorMenu
              menuRef={intentMenu.menuRef}
              isOpen={intentMenu.isOpen}
              ariaLabel="Filter by ride intent"
              selectedValue={intent}
              selectedLabel={
                {
                  all: 'All intents',
                  estimate: 'Estimated',
                  ride: 'Requested ride',
                }[intent]
              }
              options={[
                { value: 'all', label: 'All intents' },
                { value: 'estimate', label: 'Estimated' },
                { value: 'ride', label: 'Requested ride' },
              ]}
              onToggle={intentMenu.toggleMenu}
              onSelect={(value) => {
                setIntent(value as Intent);
                setRidePage(1);
                intentMenu.closeMenu();
              }}
            />
            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              ariaLabel="Filter by ride status"
              selectedValue={status}
              disabled={intent === 'estimate'}
              selectedLabel={
                statusOptions.find((option) => option.value === status)
                  ?.label ?? 'All statuses'
              }
              options={statusOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(value) => {
                setStatus(value);
                setRidePage(1);
                statusMenu.closeMenu();
              }}
            />
            <SearchInputControl
              wrapperClassName="min-w-[180px] flex-1"
              maxLength={200}
              aria-label="Search rider rides"
              placeholder="Search driver, address, or ride ID"
              value={search}
              onValueChange={(value) => {
                setSearch(value);
                setRidePage(1);
              }}
            />
          </div>
          {rideQuery.isPending ? (
            <DataState
              kind="loading"
              label="Loading ride history"
            />
          ) : rideQuery.isError ? (
            <DataState
              kind="error"
              message="Could not load ride history."
              onRetry={() => void rideQuery.refetch()}
            />
          ) : rideQuery.data.items.length === 0 ? (
            <DataState
              kind="empty"
              title="No ride activity found for these filters."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={rideQuery.data.items.map((item) => {
                const ride = item.ride;
                const estimate = item.estimate;
                const id = ride?.id ?? estimate?.id ?? '';
                const expanded = expandedRideId === id;
                return (
                  <div
                    key={`${item.activityType}:${id}`}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        {ride?.routeSnapshotUrl ? (
                          <RouteSnapshotImage
                            src={ride.routeSnapshotUrl}
                            className="h-14 w-14 shrink-0 rounded-md object-cover"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="admin-text-body font-medium">
                            {ride
                              ? formatStatus(ride.rideType)
                              : 'Estimated ride'}
                          </p>
                          {ride?.driverName ? (
                            <p className="admin-text-caption">
                              Driver:{' '}
                              {ride.driverId || ride.lastAssignedDriverId ? (
                                <Link
                                  className={`admin-touch-target inline-flex items-center ${LINK_STYLE_1}`}
                                  to={`/drivers/${ride.driverId ?? ride.lastAssignedDriverId}`}
                                >
                                  {ride.driverName}
                                </Link>
                              ) : (
                                ride.driverName
                              )}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <StatusPill
                        status={ride?.status}
                        tone={ride ? undefined : 'neutral'}
                        className="shrink-0"
                      >
                        {ride ? formatStatus(ride.status) : 'Estimated'}
                      </StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2">
                      <div>
                        <p className="admin-mobile-stat-label">When</p>
                        <p className="admin-mobile-stat-value">
                          {formatDate(item.occurredAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Fare</p>
                        <p className="admin-mobile-stat-value font-medium">
                          {ride?.fare != null ||
                          estimate?.ecorideFastFare != null
                            ? formatMoney(
                                ride?.fare ?? estimate?.ecorideFastFare ?? 0,
                              )
                            : '—'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="admin-mobile-stat-label">Route</p>
                        <p className="admin-mobile-stat-value">
                          {ride?.pickupLabel ?? estimate?.pickupLabel ?? '—'}
                          <br />
                          to{' '}
                          {ride?.destinationLabel ??
                            estimate?.destinationLabel ??
                            '—'}
                        </p>
                      </div>
                    </div>
                    {ride ? (
                      <button
                        type="button"
                        className="btn-secondary mt-3 text-xs"
                        aria-expanded={expanded}
                        onClick={() => setExpandedRideId(expanded ? null : id)}
                      >
                        {expanded
                          ? 'Hide ratings & comments'
                          : 'View ratings & comments'}
                      </button>
                    ) : null}
                    {ride && expanded ? (
                      <div className="mt-3 border-t border-border">
                        <RideRatingDetails rideId={ride.id} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
              desktop={
                <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                  <StandardTable className="standard-data-table min-w-[720px] text-sm">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell>Activity</StandardHeadCell>
                        <StandardHeadCell>When</StandardHeadCell>
                        <StandardHeadCell>Route</StandardHeadCell>
                        <StandardHeadCell numeric>Fare</StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {rideQuery.data.items.map((item) => {
                        const ride = item.ride;
                        const estimate = item.estimate;
                        const id = ride?.id ?? estimate?.id ?? '';
                        const expanded = expandedRideId === id;
                        return (
                          <Fragment key={`${item.activityType}:${id}`}>
                            <tr className="align-top">
                              <td className="px-4 py-3">
                                <div className="flex items-start gap-2">
                                  {ride?.routeSnapshotUrl ? (
                                    <RouteSnapshotImage
                                      src={ride.routeSnapshotUrl}
                                      className="h-20 w-20 rounded-md object-cover"
                                    />
                                  ) : null}
                                  <div>
                                    <span className="font-medium">
                                      {ride
                                        ? formatStatus(ride.rideType)
                                        : 'Estimated ride'}
                                    </span>
                                    <StatusPill
                                      status={ride?.status}
                                      tone={ride ? undefined : 'neutral'}
                                      className="ml-2"
                                    >
                                      {ride
                                        ? formatStatus(ride.status)
                                        : 'Estimated'}
                                    </StatusPill>
                                    {ride?.driverName ? (
                                      <div className="mt-1 text-xs">
                                        Driver:{' '}
                                        {ride.driverId ||
                                        ride.lastAssignedDriverId ? (
                                          <Link
                                            className={LINK_STYLE_1}
                                            to={`/drivers/${ride.driverId ?? ride.lastAssignedDriverId}`}
                                          >
                                            {ride.driverName}
                                          </Link>
                                        ) : (
                                          ride.driverName
                                        )}
                                      </div>
                                    ) : null}
                                    {ride ? (
                                      <button
                                        type="button"
                                        className="btn-secondary mt-2 text-xs"
                                        aria-expanded={expanded}
                                        onClick={() =>
                                          setExpandedRideId(
                                            expanded ? null : id,
                                          )
                                        }
                                      >
                                        {expanded
                                          ? 'Hide ratings & comments'
                                          : 'View ratings & comments'}
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono text-xs">
                                {formatDate(item.occurredAt)}
                              </td>
                              <td className="px-4 py-3 text-xs">
                                {ride?.pickupLabel ??
                                  estimate?.pickupLabel ??
                                  '—'}
                                <br />
                                to{' '}
                                {ride?.destinationLabel ??
                                  estimate?.destinationLabel ??
                                  '—'}
                              </td>
                              <td
                                className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}
                              >
                                {ride?.fare != null ||
                                estimate?.ecorideFastFare != null
                                  ? formatMoney(
                                      ride?.fare ??
                                        estimate?.ecorideFastFare ??
                                        0,
                                    )
                                  : '—'}
                              </td>
                            </tr>
                            {ride && expanded ? (
                              <tr>
                                <td colSpan={4}>
                                  <RideRatingDetails rideId={ride.id} />
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </div>
              }
            />
          )}
          {rideQuery.data && rideQuery.data.totalCount > 0 ? (
            <div className="mt-3">
              <DataPagination
                page={ridePage}
                totalPages={Math.max(1, rideQuery.data.totalPages)}
                canPrev={ridePage > 1}
                canNext={ridePage < rideQuery.data.totalPages}
                onPrev={() => setRidePage((page) => page - 1)}
                onNext={() => setRidePage((page) => page + 1)}
                pageSize={20}
                totalCount={rideQuery.data.totalCount}
              />
            </div>
          ) : null}
        </section>
      ) : (
        <section
          aria-label="Account actions"
          className="mt-4"
        >
          {accountQuery.isPending ? (
            <DataState
              kind="loading"
              label="Loading account actions"
            />
          ) : accountQuery.isError ? (
            <DataState
              kind="error"
              message="Could not load account actions."
              onRetry={() => void accountQuery.refetch()}
            />
          ) : accountQuery.data.items.length === 0 ? (
            <DataState
              kind="empty"
              title="No recorded account actions for this rider."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={accountQuery.data.items.map((item) => (
                <div
                  key={`${item.source}:${item.id}`}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="admin-text-body font-medium">
                      {formatStatus(item.action)}
                    </p>
                    <p className="admin-mobile-stat-value shrink-0 font-mono">
                      {formatDate(item.occurredAt)}
                    </p>
                  </div>
                  <p className="admin-text-caption mt-1 break-words">
                    {item.detail || '—'}
                  </p>
                </div>
              ))}
              desktop={
                <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                  <StandardTable className="standard-data-table min-w-full text-sm">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell>When</StandardHeadCell>
                        <StandardHeadCell>Action</StandardHeadCell>
                        <StandardHeadCell>Details</StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {accountQuery.data.items.map((item) => (
                        <tr key={`${item.source}:${item.id}`}>
                          <td className="px-4 py-3 font-mono text-xs">
                            {formatDate(item.occurredAt)}
                          </td>
                          <td className="px-4 py-3">
                            {formatStatus(item.action)}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {item.detail || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </div>
              }
            />
          )}
          {accountQuery.data && accountQuery.data.totalCount > 0 ? (
            <div className="mt-3">
              <DataPagination
                page={accountPage}
                totalPages={Math.max(1, accountQuery.data.totalPages)}
                canPrev={accountPage > 1}
                canNext={accountPage < accountQuery.data.totalPages}
                onPrev={() => setAccountPage((page) => page - 1)}
                onNext={() => setAccountPage((page) => page + 1)}
                pageSize={20}
                totalCount={accountQuery.data.totalCount}
              />
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
