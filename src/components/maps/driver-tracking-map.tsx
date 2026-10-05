import { memo, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  Tooltip,
  useMapEvents,
} from 'react-leaflet';
import AdminBasemapLayer from './admin-basemap-layer';
import { useDarkMode } from '../../hooks/use-dark-mode';
import type { AdminDriverTrackingSnapshot } from '../../types';
import type { DriverBreadcrumbPoint } from '../../hooks/use-admin-driver-tracking';
import { decodeGooglePolyline } from '../../utils/admin-driver-tracking';
import { formatStatus } from '../../utils/formatters';
import { getLeafletTileConfig } from '../../utils/map-tiles';

interface DriverTrackingMapProps {
  snapshot: AdminDriverTrackingSnapshot;
  breadcrumbs: DriverBreadcrumbPoint[];
  followDriver: boolean;
  onManualMapInteraction: () => void;
  overviewRequest?: number;
}

function createCurrentDriverIcon(
  snapshot: AdminDriverTrackingSnapshot,
): L.DivIcon {
  const heading = snapshot.location?.heading ?? 0;
  return L.divIcon({
    className: 'admin-driver-marker-shell',
    html: `<span class="admin-driver-marker admin-driver-marker--${snapshot.driver.operationalState} admin-driver-marker--tracking" aria-hidden="true" style="--driver-heading:${heading}deg"><span class="admin-driver-marker__arrow"></span></span>`,
    iconAnchor: [22, 22],
    iconSize: [44, 44],
  });
}

function createEndpointIcon(
  kind: 'pickup' | 'destination',
): L.DivIcon {
  const label = kind === 'pickup' ? 'P' : 'D';
  return L.divIcon({
    className: 'admin-route-endpoint-shell',
    html: `<span class="admin-route-endpoint admin-route-endpoint--${kind}" aria-hidden="true">${label}</span>`,
    iconAnchor: [15, 15],
    iconSize: [30, 30],
  });
}

interface MapViewControllerProps {
  currentPosition: [number, number] | null;
  followDriver: boolean;
  activeRideId: string | null;
  initialFitPoints: Array<[number, number]>;
  onManualMapInteraction: () => void;
  overviewRequest?: number;
}

function MapViewController({
  currentPosition,
  followDriver,
  activeRideId,
  initialFitPoints,
  onManualMapInteraction,
  overviewRequest = 0,
}: MapViewControllerProps) {
  const programmaticViewRef = useRef(false);
  const fittedRideIdRef = useRef<string | null>(null);
  const skipNextFollowRef = useRef(false);
  const handledOverviewRequest = useRef(0);
  const map = useMapEvents({
    dragstart: onManualMapInteraction,
    zoomstart: () => {
      if (!programmaticViewRef.current)
        onManualMapInteraction();
    },
  });

  useEffect(() => {
    if (
      !activeRideId ||
      fittedRideIdRef.current === activeRideId ||
      initialFitPoints.length < 2
    )
      return;

    programmaticViewRef.current = true;
    fittedRideIdRef.current = activeRideId;
    skipNextFollowRef.current = true;
    map.fitBounds(initialFitPoints, {
      animate: false,
      maxZoom: 16,
      padding: [48, 48],
    });
    programmaticViewRef.current = false;
  }, [activeRideId, initialFitPoints, map]);

  useEffect(() => {
    if (overviewRequest === handledOverviewRequest.current)
      return;
    handledOverviewRequest.current = overviewRequest;
    if (initialFitPoints.length < 1) return;
    programmaticViewRef.current = true;
    map.fitBounds(initialFitPoints, {
      animate: false,
      maxZoom: 16,
      padding: [48, 48],
    });
    programmaticViewRef.current = false;
  }, [overviewRequest, initialFitPoints, map]);

  useEffect(() => {
    if (skipNextFollowRef.current) {
      skipNextFollowRef.current = false;
      return;
    }
    if (followDriver && currentPosition)
      map.panTo(currentPosition, { animate: false });
  }, [currentPosition, followDriver, map]);

  return null;
}

function DriverTrackingMap({
  snapshot,
  breadcrumbs,
  followDriver,
  onManualMapInteraction,
  overviewRequest,
}: DriverTrackingMapProps) {
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const currentPosition = snapshot.location
    ? ([
        snapshot.location.latitude,
        snapshot.location.longitude,
      ] as [number, number])
    : null;
  const initialCenter =
    currentPosition ??
    (snapshot.activeRide
      ? ([
          snapshot.activeRide.pickup.latitude,
          snapshot.activeRide.pickup.longitude,
        ] as [number, number])
      : ([-13.962, 33.779] as [number, number]));
  const routePoints = useMemo(
    () =>
      decodeGooglePolyline(
        snapshot.activeRide?.routePolyline,
      ),
    [snapshot.activeRide?.routePolyline],
  );
  const breadcrumbPoints = useMemo(
    () =>
      breadcrumbs.map(
        (point) =>
          [point.latitude, point.longitude] as [
            number,
            number,
          ],
      ),
    [breadcrumbs],
  );
  const initialFitPoints = useMemo(() => {
    if (!snapshot.activeRide)
      return currentPosition ? [currentPosition] : [];
    return [
      ...(currentPosition ? [currentPosition] : []),
      [
        snapshot.activeRide.pickup.latitude,
        snapshot.activeRide.pickup.longitude,
      ] as [number, number],
      [
        snapshot.activeRide.destination.latitude,
        snapshot.activeRide.destination.longitude,
      ] as [number, number],
      ...routePoints,
    ];
  }, [currentPosition, routePoints, snapshot.activeRide]);

  return (
    <MapContainer
      center={initialCenter}
      zoom={15}
      className="admin-driver-tracking-map admin-live-map h-full w-full"
      style={{ background: tileConfig.background }}
    >
      <AdminBasemapLayer isDarkMode={isDarkMode} />
      <MapViewController
        currentPosition={currentPosition}
        followDriver={followDriver}
        activeRideId={snapshot.activeRide?.rideId ?? null}
        overviewRequest={overviewRequest}
        initialFitPoints={initialFitPoints}
        onManualMapInteraction={onManualMapInteraction}
      />

      {routePoints.length > 1 && (
        <Polyline
          positions={routePoints}
          pathOptions={{
            color: '#dc2626',
            opacity: 0.78,
            weight: 5,
          }}
        />
      )}
      {breadcrumbPoints.length > 1 && (
        <Polyline
          positions={breadcrumbPoints}
          pathOptions={{
            color: '#0891b2',
            dashArray: '5 7',
            opacity: 0.9,
            weight: 4,
          }}
        />
      )}

      {snapshot.activeRide && (
        <>
          <Marker
            position={[
              snapshot.activeRide.pickup.latitude,
              snapshot.activeRide.pickup.longitude,
            ]}
            icon={createEndpointIcon('pickup')}
            keyboard
            title={`Pickup: ${snapshot.activeRide.pickupLabel}`}
            alt={`Pickup location: ${snapshot.activeRide.pickupLabel}`}
          >
            <Tooltip
              direction="top"
              offset={[0, -14]}
              opacity={1}
            >
              <p className="font-semibold text-foreground">
                Pickup
              </p>
              <p className="text-xs text-muted-foreground">
                {snapshot.activeRide.pickupLabel}
              </p>
            </Tooltip>
          </Marker>
          <Marker
            position={[
              snapshot.activeRide.destination.latitude,
              snapshot.activeRide.destination.longitude,
            ]}
            icon={createEndpointIcon('destination')}
            keyboard
            title={`Destination: ${snapshot.activeRide.destinationLabel}`}
            alt={`Destination location: ${snapshot.activeRide.destinationLabel}`}
          >
            <Tooltip
              direction="top"
              offset={[0, -14]}
              opacity={1}
            >
              <p className="font-semibold text-foreground">
                Destination
              </p>
              <p className="text-xs text-muted-foreground">
                {snapshot.activeRide.destinationLabel}
              </p>
            </Tooltip>
          </Marker>
        </>
      )}

      {currentPosition && (
        <Marker
          position={currentPosition}
          icon={createCurrentDriverIcon(snapshot)}
          keyboard
          riseOnHover
          zIndexOffset={2_000}
          title={`${snapshot.driver.displayName} — ${formatStatus(snapshot.driver.operationalState)}`}
          alt={`${snapshot.driver.displayName}, ${formatStatus(snapshot.driver.operationalState)}`}
        >
          <Tooltip
            direction="top"
            offset={[0, -22]}
            opacity={1}
          >
            <p className="font-semibold text-foreground">
              {snapshot.driver.displayName}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatStatus(
                snapshot.driver.operationalState,
              )}{' '}
              · {formatStatus(snapshot.driver.status)}
            </p>
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}

export default memo(DriverTrackingMap);
