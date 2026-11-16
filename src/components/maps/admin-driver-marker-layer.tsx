import { memo } from 'react';
import L from 'leaflet';
import { Marker, Tooltip } from 'react-leaflet';
import type { AdminDriverMapLocation } from '../../types';
import { formatDate, formatStatus } from '../../utils/formatters';
import { markerBox } from './map-phone-classes';

interface AdminDriverMarkerLayerProps {
  drivers: AdminDriverMapLocation[];
  onSelectDriver: (driverId: string) => void;
}

function formatLocationAge(timestamp: string | null): string {
  if (!timestamp) return 'Age unavailable';
  const ageSeconds = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(timestamp)) / 1_000),
  );
  if (!Number.isFinite(ageSeconds)) return 'Age unavailable';
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const ageMinutes = Math.floor(ageSeconds / 60);
  return ageMinutes < 60
    ? `${ageMinutes}m ago`
    : `${Math.floor(ageMinutes / 60)}h ago`;
}

function createDriverIcon(driver: AdminDriverMapLocation): L.DivIcon {
  const box = markerBox(36);
  return L.divIcon({
    className: `admin-driver-marker-shell ${box.shellClass}`.trim(),
    html: `<span class="admin-driver-marker admin-driver-marker--${driver.operationalState}" aria-hidden="true"><span class="admin-driver-marker__arrow"></span></span>`,
    iconAnchor: box.iconAnchor,
    iconSize: box.iconSize,
  });
}

function AdminDriverMarkerLayer({
  drivers,
  onSelectDriver,
}: AdminDriverMarkerLayerProps) {
  return drivers.map((driver) => {
    const status = formatStatus(driver.operationalState);
    const updatedAt = formatDate(driver.locationUpdatedAtUtc, {
      emptyText: 'Timestamp unavailable',
    });
    const locationAge = formatLocationAge(driver.locationUpdatedAtUtc);
    const isReconcilingRide =
      driver.operationalState === 'engaged' && !driver.activeRideId;

    return (
      <Marker
        key={driver.driverId}
        position={[driver.location.latitude, driver.location.longitude]}
        icon={createDriverIcon(driver)}
        keyboard
        riseOnHover
        zIndexOffset={1_000}
        title={`Track ${driver.displayName} — ${status}`}
        alt={`Track ${driver.displayName}, ${status}`}
        eventHandlers={{
          click: () => onSelectDriver(driver.driverId),
        }}
      >
        <Tooltip
          direction="top"
          offset={[0, -18]}
          opacity={1}
        >
          <div className="min-w-[170px] text-xs">
            <p className="font-medium text-foreground">
              {driver.displayName}
            </p>
            <p className="text-muted-foreground">
              {status} · {formatStatus(driver.status)}
            </p>
            {driver.rideStatus && (
              <p className="text-muted-foreground">
                Ride: {formatStatus(driver.rideStatus)}
              </p>
            )}
            {isReconcilingRide && (
              <p className="text-muted-foreground">
                Ride assignment is reconciling
              </p>
            )}
            <p className="mt-1 text-muted-foreground">
              Updated {locationAge} · {updatedAt}
            </p>
            <p className="mt-1 font-medium text-foreground">
              Select to open live tracking
            </p>
          </div>
        </Tooltip>
      </Marker>
    );
  });
}

export default memo(AdminDriverMarkerLayer);
