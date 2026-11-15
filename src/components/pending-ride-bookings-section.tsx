import type { UseQueryResult } from '@tanstack/react-query';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { StatusPill } from './status-pill';
import { formatRewardAmount } from './admin-ride-booking-dialog';
import type { PendingBookingList } from '../admin-bookings-api';
import { formatDate } from '../utils/formatters';

/** Table of reward bookings held for a super administrator (Pending Ride Bookings tab). */
export function PendingRideBookingsSection({
  query,
  onOpen,
}: {
  query: UseQueryResult<PendingBookingList, Error>;
  onOpen: (bookingId: string) => void;
}) {
  const items = query.data?.items ?? [];
  return (
    <section className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Bookings with a special reward prepared by an administrator who is not a
        super administrator wait here. No ride is created and no SMS is sent
        until a super administrator approves the booking.
      </p>
      <ResponsiveDataSurface
        mobile={
          query.isPending
            ? [
                <p
                  key="loading"
                  role="status"
                  className="admin-text-caption py-8 text-center"
                >
                  Loading pending ride bookings…
                </p>,
              ]
            : query.isError
              ? [
                  <p
                    key="error"
                    role="alert"
                    className="admin-text-body py-8 text-center text-red-700"
                  >
                    Pending ride bookings could not be loaded.{' '}
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      onClick={() => void query.refetch()}
                    >
                      Retry
                    </button>
                  </p>,
                ]
              : items.length === 0
                ? [
                    <p
                      key="empty"
                      className="admin-text-caption py-8 text-center"
                    >
                      No ride bookings are waiting for approval.
                    </p>,
                  ]
                : items.map((item) => {
                    const route = `${item.pickup.label || 'Pickup'} → ${item.dropoff.label || 'Drop-off'}`;
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Review pending booking for ${item.leadName}`}
                        onClick={() => onOpen(item.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') onOpen(item.id);
                        }}
                        className="admin-mobile-data-card cursor-pointer focus:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="admin-text-body font-medium">
                              {item.leadName}
                            </p>
                            <p className="admin-text-caption">
                              {item.leadMaskedPhone}
                            </p>
                          </div>
                          {item.isStale ? (
                            <StatusPill tone="danger">Out of date</StatusPill>
                          ) : (
                            <StatusPill status="pending">Pending</StatusPill>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2">
                          <div className="col-span-2">
                            <p className="admin-mobile-stat-label">Route</p>
                            <p className="admin-mobile-stat-value [overflow-wrap:anywhere]">
                              {route}
                            </p>
                            {item.stops.length > 0 && (
                              <p className="admin-text-caption">
                                {item.stops.length} stop
                                {item.stops.length === 1 ? '' : 's'}
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="admin-mobile-stat-label">Requester</p>
                            <p className="admin-mobile-stat-value">
                              {item.requesterName}
                            </p>
                          </div>
                          <div>
                            <p className="admin-mobile-stat-label">Reward</p>
                            <p className="admin-mobile-stat-value font-medium">
                              {formatRewardAmount(item.rewardAmountMwk)}
                            </p>
                            {item.removeIfNotHonored && (
                              <p className="admin-text-caption">
                                Removed if not honored
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="admin-mobile-stat-label">Created</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatDate(item.createdAt)}
                            </p>
                          </div>
                          <div>
                            <p className="admin-mobile-stat-label">Expires</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatDate(item.expiresAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
        }
        desktop={
          <TableSurface id="table-pending-ride-bookings">
            <StandardTable className="w-full min-w-[1100px] table-fixed text-xs">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>Requester</StandardHeadCell>
                  <StandardHeadCell>Lead rider</StandardHeadCell>
                  <StandardHeadCell className="w-[26%]">Route</StandardHeadCell>
                  <StandardHeadCell>Reward</StandardHeadCell>
                  <StandardHeadCell>Created</StandardHeadCell>
                  <StandardHeadCell>Expires</StandardHeadCell>
                  <StandardHeadCell className="w-32">Status</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody>
                {query.isPending ? (
                  <tr>
                    <td
                      colSpan={7}
                      role="status"
                      className="p-8 text-center text-muted-foreground"
                    >
                      Loading pending ride bookings…
                    </td>
                  </tr>
                ) : query.isError ? (
                  <tr>
                    <td
                      colSpan={7}
                      role="alert"
                      className="p-8 text-center text-red-700"
                    >
                      Pending ride bookings could not be loaded.{' '}
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() => void query.refetch()}
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-8 text-center text-muted-foreground"
                    >
                      No ride bookings are waiting for approval.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const route = `${item.pickup.label || 'Pickup'} → ${item.dropoff.label || 'Drop-off'}`;
                    return (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        aria-label={`Review pending booking for ${item.leadName}`}
                        onClick={() => onOpen(item.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') onOpen(item.id);
                        }}
                        className="cursor-pointer border-t border-border hover:bg-muted/40 focus:bg-muted/40 focus:outline-none"
                      >
                        <td className="truncate px-4 py-2 font-medium">
                          {item.requesterName}
                        </td>
                        <td className="px-4 py-2">
                          <p className="truncate">{item.leadName}</p>
                          <p className="truncate text-muted-foreground">
                            {item.leadMaskedPhone}
                          </p>
                        </td>
                        <td
                          className="px-4 py-2"
                          title={route}
                        >
                          <p className="truncate">{route}</p>
                          {item.stops.length > 0 && (
                            <p className="text-muted-foreground">
                              {item.stops.length} stop
                              {item.stops.length === 1 ? '' : 's'}
                            </p>
                          )}
                        </td>
                        <td
                          data-sort-type="number"
                          data-sort-value={item.rewardAmountMwk}
                          className="px-4 py-2"
                        >
                          <p className="font-medium">
                            {formatRewardAmount(item.rewardAmountMwk)}
                          </p>
                          {item.removeIfNotHonored && (
                            <p className="text-muted-foreground">
                              Removed if not honored
                            </p>
                          )}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={item.createdAt}
                          className="px-4 py-2 font-mono"
                        >
                          {formatDate(item.createdAt)}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={item.expiresAt}
                          className="px-4 py-2 font-mono"
                        >
                          {formatDate(item.expiresAt)}
                        </td>
                        <td className="px-4 py-2">
                          {item.isStale ? (
                            <StatusPill tone="danger">Out of date</StatusPill>
                          ) : (
                            <StatusPill status="pending">Pending</StatusPill>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
    </section>
  );
}
