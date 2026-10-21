import { useQuery } from '@tanstack/react-query';
import {
  getRiderFavoriteDrivers,
  type RiderFavoriteDrivers,
} from '../favorite-drivers-api';
import {
  formatDate,
  formatMoney,
} from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { MetricCard } from './data-page-primitives';

export function FavoriteDriversContent({
  data,
  loading,
  error,
  onRetry,
}: {
  data?: RiderFavoriteDrivers;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  if (loading)
    return <p role="status">Loading favorite drivers…</p>;
  if (error)
    return (
      <div role="alert">
        <p>Could not load favorite drivers.</p>
        <button
          type="button"
          className="btn-secondary mt-2"
          onClick={onRetry}
        >
          Retry
        </button>
      </div>
    );
  const requests =
    data?.requests.filter(
      (request) =>
        request.status === 'pending' ||
        request.status === 'declined',
    ) ?? [];
  if (!data || (!data.drivers.length && !requests.length))
    return (
      <p>
        This rider has no favorite drivers or pending
        requests.
      </p>
    );
  return (
    <div className="space-y-4">
      {requests.map((request) => (
        <MetricCard
          key={request.id}
          variant="favorite-driver"
          label={
            request.status === 'pending'
              ? 'Awaiting driver response'
              : 'Declined'
          }
          value={request.driverName}
          note={
            <span>
              Requested {formatDate(request.createdAt)}
              {request.decidedAt
                ? ` · Responded ${formatDate(request.decidedAt)}`
                : ''}
            </span>
          }
        />
      ))}
      {data.drivers.map((favorite) => {
        const metrics = favorite.metrics;
        const values = [
          ['Total KM', metrics.totalKm.toFixed(1)],
          [
            'Total Time',
            `${Math.floor(metrics.totalSeconds / 3600)}h ${Math.floor((metrics.totalSeconds % 3600) / 60)}m`,
          ],
          [
            'Total Trips',
            metrics.totalTrips.toLocaleString(),
          ],
          ['Total Spent', formatMoney(metrics.totalSpent)],
          [
            'Rating given',
            metrics.averageRatingGiven?.toFixed(2) ??
              'Not rated',
          ],
          [
            'Rating received',
            metrics.averageRatingReceived?.toFixed(2) ??
              'Not rated',
          ],
        ];
        return (
          <MetricCard
            key={favorite.id}
            variant="favorite-driver"
            label={`Active favorite · ${favorite.driver.status.replace(/_/g, ' ')}`}
            value={`${favorite.driver.firstName} ${favorite.driver.lastName}`}
            note={
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 py-3 sm:grid-cols-3">
                  {values.map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="font-semibold text-foreground">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <span>
                  Added {formatDate(favorite.addedAt)}
                  {metrics.includesEstimates
                    ? ' · Includes estimated distance or time'
                    : ''}
                </span>
              </>
            }
          />
        );
      })}
    </div>
  );
}

export function FavoriteDriversPanel({
  riderId,
  onClose,
}: {
  riderId: string;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ['riderFavoriteDrivers', riderId],
    queryFn: ({ signal }) =>
      getRiderFavoriteDrivers(riderId, signal),
  });
  return (
    <AdminSidePanel
      labelledBy="rider-favorite-drivers-title"
      onClose={onClose}
      size="xl"
    >
      <header className="flex items-center justify-between gap-2 px-4 py-4 mb-4 border-b border-border">
        <h3
          id="rider-favorite-drivers-title"
          className="text-base font-semibold text-foreground"
        >
          Favorite Drivers
        </h3>
        <button
          type="button"
          className="btn-secondary"
          onClick={onClose}
        >
          Close
        </button>
      </header>
      <div className="space-y-2 px-4 pb-4">
        <FavoriteDriversContent
          data={query.data}
          loading={query.isPending}
          error={query.isError}
          onRetry={() => void query.refetch()}
        />
      </div>
    </AdminSidePanel>
  );
}
