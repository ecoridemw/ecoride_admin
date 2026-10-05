import { Fragment } from 'react';
import { RideRatingDetails } from './ride-audit-timeline';
import { AdminSidePanel } from './admin-side-panel';
import { RouteSnapshotImage } from './route-snapshot-image';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import {
  getAdminWalletAudit,
  getRideActivity,
  getRider,
} from '../api';
import type { RiderDetails } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../utils/formatters';
import { formatAppVersion } from '../utils/version-utils';
import { formatContactValue } from './contact-cell';
import {
  MetricCard,
  MetricsGridFive,
  StandardTable,
  StandardHeadCell,
} from './data-page-primitives';
import { ProfilePicturePortal } from './profile-picture-portal';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';
import {
  LINK_STYLE_1,
  TITLE_STYLE_1,
} from './shared-classes-2';
import { setSelectedRiderId } from '@/utils/common-functions';

function getInitials(name: string | undefined) {
  if (!name) return '';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function formatDistance(meters?: number) {
  if (!meters || meters <= 0) return '—';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds?: number) {
  if (!seconds || seconds <= 0) return '—';
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0
    ? `${hours}h ${minutes}m`
    : `${hours}h`;
}

function getRideStatusBadge(status: string) {
  const normalized = status.toLowerCase();
  if (normalized === 'completed')
    return 'badge badge-green';
  if (normalized === 'cancelled') return 'badge badge-red';
  if (normalized === 'scheduled') return 'badge badge-blue';
  if (normalized.includes('payment'))
    return 'badge badge-yellow';
  return 'badge badge-gray';
}

export function RiderDetailsDialog({
  riderId,
  onClose,
}: {
  riderId: string;
  onClose: () => void;
}) {
  const [expandedRatings, setExpandedRatings] = useState<
    Set<string>
  >(new Set());
  const toggleRatings = (id: string) =>
    setExpandedRatings((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const { user } = useAuth();
  const canAuditWallets = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const [searchParams, setSearchParams] = useSearchParams();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const riderQuery = useQuery<RiderDetails>({
    queryKey: adminQueryKeys.riders.byId(riderId),
    queryFn: () => getRider(riderId),
    staleTime: 30_000,
  });
  const walletQuery = useQuery({
    queryKey: adminQueryKeys.wallets.audit(riderId, {
      page: 1,
      pageSize: 1,
    }),
    queryFn: () =>
      getAdminWalletAudit(riderId, {
        page: 1,
        pageSize: 1,
      }),
    staleTime: 30_000,
  });
  const conversionQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.riders.byId(riderId),
      'conversion',
    ],
    queryFn: ({ signal }) =>
      getRideActivity(
        { riderId, page: 1, pageSize: 1, scope: 'all' },
        signal,
      ),
    staleTime: 30_000,
  });
  const [profilePicture, setProfilePicture] = useState<{
    url: string | undefined;
    name: string | undefined;
  } | null>(null);

  const isWalletAuditOpen =
    searchParams.get('walletAudit') === 'true';

  const setWalletAuditOpen = (open: boolean) => {
    const nextParams = new URLSearchParams(searchParams);
    if (open) {
      if (!nextParams.has('riderId')) {
        nextParams.set('riderId', riderId);
      }
      nextParams.set('walletAudit', 'true');
    } else {
      nextParams.delete('walletAudit');
      void walletQuery.refetch();
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleClose = () => {
    if (isWalletAuditOpen) {
      setWalletAuditOpen(false);
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('walletAudit');
    setSearchParams(nextParams, { replace: true });
    onClose();
  };

  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  if (typeof document === 'undefined') return null;

  return (
    <>
      <AdminSidePanel
        labelledBy="rider-details-title"
        onClose={handleClose}
        size="xl"
        closeDisabled={canAuditWallets && isWalletAuditOpen}
      >
        <div
          ref={dialogRef}
          className="relative z-10 flex w-full flex-col overflow-hidden bg-card text-card-foreground min-h-full"
        >
          <div className="flex items-center justify-between gap-4 px-6 mt-5">
            <div className="flex flex-row items-center justify-start gap-2">
              {riderQuery.data?.profilePictureUrl ? (
                <button
                  type="button"
                  className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full"
                  onClick={() =>
                    setProfilePicture({
                      url: riderQuery.data
                        ?.profilePictureUrl,
                      name: riderQuery.data?.fullName,
                    })
                  }
                  aria-label={`View ${riderQuery.data?.fullName}'s profile picture`}
                >
                  <img
                    src={riderQuery.data?.profilePictureUrl}
                    alt=""
                    className="h-24 w-24 rounded-full object-cover"
                  />
                </button>
              ) : (
                <button
                  type="button"
                  className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                  onClick={() =>
                    handleSelectRider(
                      riderQuery.data?.id ?? null,
                    )
                  }
                  aria-label={`View ${riderQuery.data?.fullName}`}
                >
                  {getInitials(riderQuery.data?.fullName)}
                </button>
              )}
              <div>
                <h2
                  id="rider-details-title"
                  className={TITLE_STYLE_1}
                >
                  {riderQuery.data?.fullName ??
                    'Loading rider...'}
                </h2>
                <div className="mt-0 flex flex-col items-start gap-1 text-xs text-muted-foreground">
                  {/* user id */}
                  <div className="flex flex-row items-start gap-1">
                    {riderQuery.data?.id && (
                      <span>{riderQuery.data?.id}</span>
                    )}
                  </div>
                  {/* user email and phone number */}
                  <div className="flex flex-row items-start gap-1">
                    {riderQuery.data?.email && (
                      <span>
                        {formatContactValue(
                          riderQuery.data?.email,
                          '-',
                        )}
                      </span>
                    )}
                    {riderQuery.data?.phone && (
                      <span>·</span>
                    )}
                    {riderQuery.data?.phone && (
                      <span>
                        {formatContactValue(
                          riderQuery.data?.phone,
                          '-',
                        )}
                      </span>
                    )}
                  </div>
                  {/* activity and app badges */}
                  {riderQuery.data ? (
                    <div className="flex flex-row items-center gap-1.5">
                      <span
                        className={
                          riderQuery.data.isActive
                            ? 'badge badge-green'
                            : 'badge badge-red'
                        }
                      >
                        {riderQuery.data.isActive
                          ? 'Active'
                          : 'Inactive'}
                      </span>
                      {riderQuery.data.appVersion ||
                      riderQuery.data.platform ? (
                        <span
                          className="badge badge-gray font-mono inline-flex items-center gap-1"
                          title={
                            riderQuery.data.platform
                              ? `${riderQuery.data.platform.toLowerCase() === 'ios' ? 'iOS' : 'Android'} ${riderQuery.data.appVersion ? formatAppVersion(riderQuery.data.appVersion) : ''}`.trim()
                              : `App ${riderQuery.data.appVersion ? formatAppVersion(riderQuery.data.appVersion) : '—'}`
                          }
                        >
                          {(() => {
                            const platform =
                              riderQuery.data.platform?.toLowerCase();
                            const Icon =
                              platform === 'android'
                                ? AndroidIcon
                                : platform === 'ios'
                                  ? AppleIcon
                                  : null;
                            return Icon ? (
                              <Icon
                                sx={{ fontSize: 13 }}
                                className="text-muted-foreground"
                                aria-label={platform}
                              />
                            ) : null;
                          })()}
                          <span>
                            {riderQuery.data.appVersion
                              ? formatAppVersion(
                                  riderQuery.data
                                    .appVersion,
                                )
                              : 'App —'}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              className="admin-icon-button"
              onClick={handleClose}
              aria-label="Close rider details"
            >
              <CloseOutlinedIcon sx={{ fontSize: 18 }} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {riderQuery.isLoading ? (
              <div className="p-5 text-sm text-muted-foreground">
                Loading rider details...
              </div>
            ) : riderQuery.isError ? (
              <div
                className="p-5 text-sm text-destructive"
                role="alert"
              >
                Failed to load rider details.
              </div>
            ) : riderQuery.data ? (
              <>
                <div className="p-5">
                  <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      Joined:{' '}
                      <span className="font-mono text-foreground">
                        {formatDate(
                          riderQuery.data.createdAt,
                        )}
                      </span>
                    </span>
                    <span>
                      Last ride:{' '}
                      <span className="font-mono text-foreground">
                        {formatDate(
                          riderQuery.data.lastRideAt,
                        )}
                      </span>
                    </span>
                  </div>
                  <MetricsGridFive>
                    <MetricCard
                      label="Total Rides"
                      value={riderQuery.data.totalRides.toLocaleString()}
                      note="All time"
                    />
                    <MetricCard
                      label="Total Spent"
                      value={formatMoney(
                        riderQuery.data.totalAmountSpent,
                      )}
                      note="All time"
                    />
                    <MetricCard
                      label="Wallet Balance"
                      value={
                        walletQuery.isLoading
                          ? '…'
                          : walletQuery.isError
                            ? '—'
                            : formatMoney(
                                walletQuery.data
                                  ?.totalDisplayedBalance ??
                                  0,
                              )
                      }
                      note={
                        walletQuery.isLoading ? (
                          'Loading balance…'
                        ) : walletQuery.isError ? (
                          'Failed to load balance'
                        ) : walletQuery.data ? (
                          <span className="block">
                            {/* <span>
                              {formatMoney(
                                walletQuery.data.rideHubAvailableBalance,
                              )}{' '}
                              spendable ·{' '}
                              {formatMoney(
                                walletQuery.data.rideHubReservedBalance,
                              )}{' '}
                              reserved
                            </span> */}
                            {canAuditWallets ? (
                              <span
                                className={`block ${LINK_STYLE_1}`}
                              >
                                View wallet audit →
                              </span>
                            ) : null}
                          </span>
                        ) : undefined
                      }
                      onClick={
                        canAuditWallets
                          ? () => setWalletAuditOpen(true)
                          : undefined
                      }
                    />
                    <MetricCard
                      label="Ride Requests"
                      value={
                        conversionQuery.isPending
                          ? '…'
                          : conversionQuery.isError
                            ? '—'
                            : conversionQuery.data.metrics.requestedRideCount.toLocaleString()
                      }
                      note="All time"
                    />
                    <MetricCard
                      label="Conversion Rate"
                      value={
                        conversionQuery.isPending
                          ? '…'
                          : conversionQuery.isError ||
                              conversionQuery.data.metrics
                                .conversionRatePercent ==
                                null
                            ? '—'
                            : `${conversionQuery.data.metrics.conversionRatePercent.toFixed(1)}%`
                      }
                      note={
                        conversionQuery.isPending
                          ? 'Loading conversion…'
                          : conversionQuery.isError
                            ? 'Unable to load conversion'
                            : `${conversionQuery.data.metrics.requestedRideCount} requests / ${conversionQuery.data.metrics.estimatedIntentCount} estimates`
                      }
                    />
                  </MetricsGridFive>
                  {conversionQuery.isError && (
                    <p
                      role="alert"
                      className="mt-3 text-xs text-destructive"
                    >
                      Unable to load rider conversion.{' '}
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          void conversionQuery.refetch()
                        }
                      >
                        Retry
                      </button>
                    </p>
                  )}
                </div>

                <div className="px-5 pb-6">
                  <h3 className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground">
                    Ride History
                  </h3>
                  {riderQuery.data.rides.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
                      No rides found for this rider.
                    </div>
                  ) : (
                    <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                      <StandardTable className="standard-data-table min-w-full table-fixed text-sm">
                        <thead className="table-head-standard">
                          <tr>
                            <StandardHeadCell className="w-[216px]">
                              Ride Detail
                            </StandardHeadCell>
                            <StandardHeadCell className="w-[144px]">
                              Timeline
                            </StandardHeadCell>
                            <StandardHeadCell className="w-[132px]">
                              Route Details
                            </StandardHeadCell>
                            <StandardHeadCell className="text-right w-[102px]">
                              Fare
                            </StandardHeadCell>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {riderQuery.data.rides.map(
                            (ride) => (
                              <Fragment key={ride.rideId}>
                                <tr className="align-top">
                                  <td className="px-4 py-4">
                                    <div className="flex items-start gap-3">
                                      {ride.routeSnapshotUrl ? (
                                        <RouteSnapshotImage
                                          src={
                                            ride.routeSnapshotUrl
                                          }
                                          className="h-32 w-32 rounded-md border border-border object-cover"
                                        />
                                      ) : (
                                        <div className="flex h-32 w-32 items-center justify-center rounded-md border border-dashed border-border bg-muted text-[11px] text-muted-foreground">
                                          No map
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-sm font-semibold text-foreground">
                                            {formatStatus(
                                              ride.rideType,
                                            )}
                                          </span>
                                          <span
                                            className={getRideStatusBadge(
                                              ride.status,
                                            )}
                                          >
                                            {formatStatus(
                                              ride.status,
                                            )}
                                          </span>
                                        </div>
                                        <div className="mt-1 text-xs text-muted-foreground">
                                          {formatStatus(
                                            ride.paymentType,
                                          )}
                                          {ride.isCorporateRide
                                            ? ' • Corporate'
                                            : ''}
                                        </div>
                                        <div className="mt-2 text-xs text-muted-foreground">
                                          Driver:{' '}
                                          {ride.driverName ??
                                            'Unassigned'}
                                        </div>
                                        <div className="mt-2 text-xs text-muted-foreground">
                                          Rating given (to
                                          driver):{' '}
                                          {ride.ratingGiven
                                            ? `${ride.ratingGiven.rating}/5`
                                            : '—'}
                                        </div>
                                        <div className="mt-1 text-xs text-muted-foreground">
                                          Rating received
                                          (from driver):{' '}
                                          {ride.ratingReceived
                                            ? `${ride.ratingReceived.rating}/5${ride.ratingReceived.forgiven ? ' · Forgiven' : ''}`
                                            : '—'}
                                        </div>
                                        {ride.automaticDriverRating && (
                                          <div className="mt-1 text-xs text-muted-foreground">
                                            Automatic driver
                                            rating:{' '}
                                            {
                                              ride
                                                .automaticDriverRating
                                                .rating
                                            }
                                            /5
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      className="btn-secondary mt-2 text-xs"
                                      aria-expanded={expandedRatings.has(
                                        ride.rideId,
                                      )}
                                      onClick={() =>
                                        toggleRatings(
                                          ride.rideId,
                                        )
                                      }
                                    >
                                      {expandedRatings.has(
                                        ride.rideId,
                                      )
                                        ? 'Hide ratings & comments'
                                        : 'View ratings & comments'}
                                    </button>
                                  </td>
                                  <td
                                    data-sort-type="date"
                                    data-sort-value={
                                      ride.requestTime ?? ''
                                    }
                                    className="px-4 py-4 text-xs font-mono text-muted-foreground"
                                  >
                                    <div>
                                      Requested:{' '}
                                      {formatDate(
                                        ride.requestTime,
                                      )}
                                    </div>
                                    <div className="mt-1">
                                      Started:{' '}
                                      {formatDate(
                                        ride.startedAt,
                                      )}
                                    </div>
                                    <div className="mt-1">
                                      Ended:{' '}
                                      {formatDate(
                                        ride.completedAt,
                                      )}
                                    </div>
                                    <div className="mt-2 font-sans font-medium text-foreground">
                                      {formatDuration(
                                        ride.durationSeconds,
                                      )}{' '}
                                      •{' '}
                                      {formatDistance(
                                        ride.distanceMeters,
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-xs text-muted-foreground">
                                    <div className="max-w-[280px] truncate font-medium text-foreground">
                                      {ride.pickupLabel}
                                    </div>
                                    <div className="mt-1 max-w-[280px] truncate">
                                      to {ride.dropoffLabel}
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-right text-xs">
                                    <div className="font-semibold text-foreground">
                                      {formatMoney(
                                        ride.grossFare,
                                      )}
                                    </div>
                                    <div className="mt-1 text-muted-foreground">
                                      Rider payable{' '}
                                      {formatMoney(
                                        ride.actualFare,
                                      )}
                                    </div>
                                  </td>
                                </tr>
                                {expandedRatings.has(
                                  ride.rideId,
                                ) && (
                                  <tr>
                                    <td colSpan={4}>
                                      <RideRatingDetails
                                        rideId={ride.rideId}
                                      />
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            ),
                          )}
                        </tbody>
                      </StandardTable>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
        <ProfilePicturePortal
          imageUrl={profilePicture?.url ?? null}
          alt={profilePicture?.name ?? 'Rider'}
          onClose={() => setProfilePicture(null)}
        />
      </AdminSidePanel>

      {canAuditWallets && isWalletAuditOpen ? (
        <WalletAuditDrawer
          key={riderId}
          wallet={{
            userId: riderId,
            name: riderQuery.data?.fullName ?? 'Rider',
            email: riderQuery.data?.email,
            phone: riderQuery.data?.phone,
            walletHandle: walletQuery.data?.walletHandle,
          }}
          onClose={() => setWalletAuditOpen(false)}
        />
      ) : null}
    </>
  );
}
