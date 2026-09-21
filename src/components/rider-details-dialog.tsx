import { RouteSnapshotImage } from './route-snapshot-image';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { getRider } from '../api';
import type { RiderDetails } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { formatContactValue } from './contact-cell';
import { MetricCard, MetricsGrid, StandardTable, StandardHeadCell } from './data-page-primitives';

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
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function getRideStatusBadge(status: string) {
  const normalized = status.toLowerCase();
  if (normalized === 'completed') return 'badge badge-green';
  if (normalized === 'cancelled') return 'badge badge-red';
  if (normalized === 'scheduled') return 'badge badge-blue';
  if (normalized.includes('payment')) return 'badge badge-yellow';
  return 'badge badge-gray';
}

export function RiderDetailsDialog({ riderId, onClose }: { riderId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const riderQuery = useQuery<RiderDetails>({
    queryKey: adminQueryKeys.riders.byId(riderId),
    queryFn: () => getRider(riderId),
    staleTime: 30_000,
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <button type="button" className="absolute inset-0" aria-label="Close rider details" onClick={onClose} />

      <div
        ref={dialogRef}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rider-details-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <h2 id="rider-details-title" className="text-lg font-semibold text-foreground">
              {riderQuery.data?.fullName ?? 'Loading rider...'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{formatContactValue(riderQuery.data?.email, '-')}</span>
              <span>{formatContactValue(riderQuery.data?.phone, '-')}</span>
              {riderQuery.data ? (
                <span className={riderQuery.data.isActive ? 'badge badge-green' : 'badge badge-red'}>
                  {riderQuery.data.isActive ? 'Active' : 'Inactive'}
                </span>
              ) : null}
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="admin-icon-button"
            onClick={onClose}
            aria-label="Close rider details"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {riderQuery.isLoading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading rider details...</div>
          ) : riderQuery.isError ? (
            <div className="p-6 text-sm text-destructive" role="alert">
              Failed to load rider details.
            </div>
          ) : riderQuery.data ? (
            <>
              <div className="p-5">
                <MetricsGrid>
                  <MetricCard label="Total Rides" value={riderQuery.data.totalRides.toLocaleString()} />
                  <MetricCard label="Total Spent" value={formatMoney(riderQuery.data.totalAmountSpent)} />
                  <MetricCard label="Joined" value={formatDate(riderQuery.data.createdAt)} />
                  <MetricCard label="Last Ride" value={formatDate(riderQuery.data.lastRideAt)} />
                </MetricsGrid>
              </div>

              <div className="px-5 pb-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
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
                          <th>Ride</th>
                          <StandardHeadCell>Timeline</StandardHeadCell>
                          <th>Route</th>
                          <th className="text-right">Fare</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {riderQuery.data.rides.map((ride) => (
                          <tr key={ride.rideId} className="align-top">
                            <td className="px-4 py-4">
                              <div className="flex items-start gap-3">
                                {ride.routeSnapshotUrl ? (
                                  <RouteSnapshotImage
                                    src={ride.routeSnapshotUrl}
                                    className="h-16 w-16 rounded-md border border-border object-cover"
                                  />
                                ) : (
                                  <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border bg-muted text-[11px] text-muted-foreground">
                                    No map
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-foreground">
                                      {formatStatus(ride.rideType)}
                                    </span>
                                    <span className={getRideStatusBadge(ride.status)}>{formatStatus(ride.status)}</span>
                                  </div>
                                  <div className="mt-1 text-xs text-muted-foreground">
                                    {formatStatus(ride.paymentType)}
                                    {ride.isCorporateRide ? ' • Corporate' : ''}
                                  </div>
                                  <div className="mt-2 text-xs text-muted-foreground">
                                    Driver: {ride.driverName ?? 'Unassigned'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={ride.requestTime ?? ''}
                              className="px-4 py-4 text-xs font-mono text-muted-foreground"
                            >
                              <div>Requested: {formatDate(ride.requestTime)}</div>
                              <div className="mt-1">Started: {formatDate(ride.startedAt)}</div>
                              <div className="mt-1">Ended: {formatDate(ride.completedAt)}</div>
                              <div className="mt-2 font-sans font-medium text-foreground">
                                {formatDuration(ride.durationSeconds)} • {formatDistance(ride.distanceMeters)}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-xs text-muted-foreground">
                              <div className="max-w-[280px] truncate font-medium text-foreground">
                                {ride.pickupLabel}
                              </div>
                              <div className="mt-1 max-w-[280px] truncate">to {ride.dropoffLabel}</div>
                            </td>
                            <td className="px-4 py-4 text-right text-xs">
                              <div className="font-semibold text-foreground">{formatMoney(ride.actualFare)}</div>
                              <div className="mt-1 text-muted-foreground">Gross {formatMoney(ride.grossFare)}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
