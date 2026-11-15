import { formatCoordinates } from '../utils/formatters';

export function CoordinateLink({
  latitude,
  longitude,
}: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}) {
  if (
    latitude == null ||
    longitude == null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    return <>—</>;
  const coordinates = `${latitude},${longitude}`;
  return (
    <a
      className="text-blue-600 underline underline-offset-2 dark:text-blue-400 max-sm:-my-3 max-sm:inline-block max-sm:py-3"
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${formatCoordinates(latitude, longitude)} in Google Maps`}
    >
      {formatCoordinates(latitude, longitude)}
    </a>
  );
}
