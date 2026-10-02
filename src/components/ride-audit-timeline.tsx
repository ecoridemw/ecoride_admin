import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { getRideAuditHistory, type AdminRideAuditEntry } from '../api';
import { formatDate } from '../utils/formatters';
import {
  StandardTable,
  StandardTableHead,
  StandardHeadCell,
  TableSurface,
  toTitleCase,
} from './data-page-primitives';
import { setSelectedRiderId } from '../utils/common-functions';

const stageLabels: Record<string, string> = {
  ride_requested: 'Requested',
  ride_accepted: 'Accepted',
  driver_arrived: 'Driver arrived',
  trip_started: 'Pickup',
  trip_completed: 'Completed',
  dropoff: 'Drop-off',
  scheduled: 'Scheduled pickup',
  admin_reassign: 'Reassignment',
  admin_redispatch: 'Re-dispatch',
  ride_dispatch_retry: 'Dispatch retry',
  auto_match_ttl_exceeded: 'Dispatch expired',
};
const actorLink =
  'font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';
function Description({ entry }: { entry: AdminRideAuditEntry }) {
  const name =
    entry.relatedDriverName ?? (entry.driverId ? entry.actorName : undefined);
  const id = entry.relatedDriverId ?? entry.driverId;
  if (!name || !id || !entry.description.includes(name))
    return <>{entry.description}</>;
  const at = entry.description.indexOf(name);
  return (
    <>
      {entry.description.slice(0, at)}
      <Link className={actorLink} to={`/drivers/${id}`}>
        {name}
      </Link>
      {entry.description.slice(at + name.length)}
    </>
  );
}
export function RideAuditTimeline({
  rideId,
  onAdminSelected,
}: {
  rideId: string;
  onAdminSelected: (id: string) => void;
}) {
  const query = useQuery({
    queryKey: ['rideAuditHistory', rideId],
    queryFn: ({ signal }) => getRideAuditHistory(rideId, signal),
    refetchInterval: 30_000,
  });

  const [searchParams, setSearchParams] = useSearchParams();

  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-foreground">
        Ride Audit Timeline
      </p>
      {query.isLoading && (
        <p className="text-xs text-muted-foreground">Loading ride history…</p>
      )}
      {query.isError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          Ride history is unavailable.{' '}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {query.data && (
        <TableSurface>
          <StandardTable className="w-full min-w-[720px] text-xs">
            <StandardTableHead>
              <tr>
                <StandardHeadCell>Date / Time</StandardHeadCell>
                <StandardHeadCell>Stage / Action</StandardHeadCell>
                <StandardHeadCell>By</StandardHeadCell>
                <StandardHeadCell>Description</StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {query.data.timeline.map((entry) => (
                <tr key={entry.id}>
                  <td
                    className="px-4 py-2 font-mono"
                    data-sort-type="date"
                    data-sort-value={entry.occurredAt}
                  >
                    {formatDate(entry.occurredAt)}
                  </td>
                  <td className="px-4 py-2">
                    {stageLabels[entry.eventType] ??
                      toTitleCase(entry.eventType.replace(/_/g, ' '))}
                  </td>
                  <td className="px-4 py-2">
                    {entry.actorType === 'admin' && entry.actorId ? (
                      <button
                        type="button"
                        className={actorLink}
                        onClick={() => onAdminSelected(entry.actorId!)}
                      >
                        {entry.actorName || 'Admin account'}
                      </button>
                    ) : entry.driverId ? (
                      <Link
                        className={actorLink}
                        to={`/drivers/${entry.driverId}`}
                      >
                        {entry.actorName || 'Driver'}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleSelectRider(entry.actorId ?? null);
                        }}
                      >
                        {entry.actorName || entry.actorType || '—'}
                        {/* {ride.riderName || 'Unknown rider'} */}
                      </button>
                      // <Link
                      //   className={actorLink}
                      //   to={`/riders/${entry.actorId}`}
                      // >
                      //   {entry.actorName || entry.actorType || '—'}
                      // </Link>
                    )}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    <Description entry={entry} />
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      )}
    </div>
  );
}
