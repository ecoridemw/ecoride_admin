import { Link } from 'react-router-dom';

/** Driver name in the vehicle request driver panel, linked to the driver detail page. */
export function DriverProfileNameLink({
  driverId,
  fullName,
}: {
  driverId: string;
  fullName: string;
}) {
  return (
    <Link
      to={`/drivers/${encodeURIComponent(driverId)}`}
      className="admin-touch-target inline-flex items-center text-blue-600 underline decoration-blue-400 underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-blue-400"
    >
      {fullName}
      <span className="sr-only"> (open driver profile)</span>
    </Link>
  );
}

/** Driver context panel title: a loading label until the driver loads, then the linked name. */
export function DriverPanelTitle({
  driver,
  requestedDriverId,
}: {
  driver: { id?: string; fullName?: string } | undefined;
  requestedDriverId: string;
}) {
  if (!driver?.fullName) return 'Loading driver...';
  return (
    <DriverProfileNameLink
      driverId={driver.id || requestedDriverId}
      fullName={driver.fullName}
    />
  );
}
