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
      to={`/drivers/${driverId}`}
      aria-label={`Open driver profile for ${fullName}`}
      className="text-foreground hover:text-primary-600"
    >
      {fullName}
    </Link>
  );
}
