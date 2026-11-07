import { useQuery } from '@tanstack/react-query';
import { reverseGeocodeLocation } from '../api';
import { DetailItem } from './detail-item';
import { CoordinateLink } from './coordinate-link';

export function ActualDropoffDetails({
  latitude,
  longitude,
}: {
  latitude?: number | null;
  longitude?: number | null;
}) {
  const hasCoordinates =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180;
  const location = useQuery({
    queryKey: [
      'actual-dropoff-address',
      latitude,
      longitude,
    ],
    queryFn: ({ signal }) => {
      if (!hasCoordinates)
        throw new Error(
          'Drop-off coordinates are unavailable.',
        );
      return reverseGeocodeLocation(
        latitude,
        longitude,
        signal,
      );
    },
    enabled: hasCoordinates,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const unavailable = !hasCoordinates
    ? 'Not recorded'
    : location.isPending
      ? 'Loading…'
      : 'Unavailable';
  const label =
    location.data?.poiNameCity?.trim() ||
    location.data?.poiName?.trim() ||
    location.data?.name?.trim() ||
    location.data?.formattedAddress?.trim();

  return (
    <>
      <DetailItem
        label="Actual Drop-off Label"
        value={label || unavailable}
      />
      <DetailItem
        label="Actual Drop-off Address"
        value={
          location.data?.formattedAddress?.trim() ||
          unavailable
        }
      />
      <DetailItem
        label="Actual Drop-off Coordinates"
        value={
          hasCoordinates ? (
            <CoordinateLink
              latitude={latitude}
              longitude={longitude}
            />
          ) : (
            'Not recorded'
          )
        }
        mono
      />
      {/* {hasCoordinates && (
        <div className="space-y-1 sm:col-span-2 xl:col-span-4">
          <p className="text-xs text-muted-foreground">
            Last recorded point of the completed route. Label and address are
            resolved from this location.
          </p>
          {location.isError && (
            <div className="space-y-1" role="alert">
              <p className="text-xs text-muted-foreground">
                Drop-off label and address could not be loaded.
              </p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  void location.refetch();
                }}
              >
                Retry drop-off address
              </button>
            </div>
          )}
        </div>
      )} */}
    </>
  );
}
