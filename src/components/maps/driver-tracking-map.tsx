import { Fragment, memo, useEffect, useMemo, useRef } from 'react';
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
import type {
  AdminDriverRideMovementItem,
  AdminRoutePointOfInterest,
} from '../../api';
import type { AdminDriverTrackingSnapshot } from '../../types';
import type { DriverBreadcrumbPoint } from '../../hooks/use-admin-driver-tracking';
import { decodeGooglePolyline } from '../../utils/admin-driver-tracking';
import { formatCoordinates, formatDate, formatStatus } from '../../utils/formatters';
import { getLeafletTileConfig } from '../../utils/map-tiles';
import {
  PHASE_ROUTE_COLORS,
  decodePhasePoints,
  formatRoutePhaseDistance,
  toValidLatLng,
  type LatLngTuple,
} from '../../utils/ride-route-snapshot';
import {
  collectReplayFitPoints,
  formatReplaySpeed,
  formatReplayTimestamp,
  type ReplayFrame,
} from '../../utils/driver-movement-replay';
import { PHONE_MAP_CONTROLS, markerBox } from './map-phone-classes';

export interface DriverTrackingReplayState {
  rides: AdminDriverRideMovementItem[];
  selectedRideId: string | null;
  currentFrame: ReplayFrame | null;
  approachTravelled: LatLngTuple[];
  inProgressTravelled: LatLngTuple[];
  fitRequest?: number;
  onSelectRide?: (rideId: string) => void;
}

interface DriverTrackingMapProps {
  snapshot: AdminDriverTrackingSnapshot;
  breadcrumbs: DriverBreadcrumbPoint[];
  followDriver: boolean;
  onManualMapInteraction: () => void;
  overviewRequest?: number;
  replay?: DriverTrackingReplayState | null;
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

function createReplayDriverIcon(heading: number | null): L.DivIcon {
  const deg = heading ?? 0;
  return L.divIcon({
    className: 'admin-driver-marker-shell',
    html: `<span class="admin-driver-marker admin-driver-marker--engaged admin-driver-marker--tracking" aria-hidden="true" style="--driver-heading:${deg}deg"><span class="admin-driver-marker__arrow"></span></span>`,
    iconAnchor: [22, 22],
    iconSize: [44, 44],
  });
}

type EndpointKind = 'accepted' | 'pickup' | 'destination' | 'cancelled';

const ENDPOINT_LABEL: Record<EndpointKind, string> = {
  accepted: 'S',
  pickup: 'P',
  destination: 'D',
  cancelled: 'X',
};

function createEndpointIcon(kind: EndpointKind): L.DivIcon {
  const label = ENDPOINT_LABEL[kind];
  const box = markerBox(30);
  return L.divIcon({
    className: `admin-route-endpoint-shell ${box.shellClass}`.trim(),
    html: `<span class="admin-route-endpoint admin-route-endpoint--${kind}" aria-hidden="true">${label}</span>`,
    iconAnchor: box.iconAnchor,
    iconSize: box.iconSize,
  });
}

function ReplayPoiMarker({
  kind,
  poi,
  fallbackTitle,
  fallbackTimestamp,
  opacity = 1,
}: {
  kind: EndpointKind;
  poi: AdminRoutePointOfInterest;
  fallbackTitle: string;
  fallbackTimestamp?: string | null;
  opacity?: number;
}) {
  const position = toValidLatLng(poi.latitude, poi.longitude);
  if (!position) return null;
  const label = poi.label || fallbackTitle;
  const timestamp = poi.recordedAt ?? fallbackTimestamp ?? null;

  return (
    <Marker
      position={position}
      icon={createEndpointIcon(kind)}
      opacity={opacity}
      keyboard
      zIndexOffset={kind === 'cancelled' || kind === 'accepted' ? 1_200 : 1_000}
      title={`${ENDPOINT_LABEL[kind]} · ${label}`}
      alt={`${ENDPOINT_LABEL[kind]} · ${label}`}
    >
      <Tooltip
        direction="top"
        offset={[0, -14]}
        opacity={1}
      >
        <div className="min-w-[160px] space-y-0.5 text-xs">
          <p className="font-medium text-foreground">
            {ENDPOINT_LABEL[kind]} · {label}
          </p>
          <p className="font-mono text-muted-foreground">
            {formatCoordinates(position[0], position[1])}
          </p>
          {timestamp ? (
            <p className="font-mono text-muted-foreground">
              {formatDate(timestamp)}
            </p>
          ) : null}
        </div>
      </Tooltip>
    </Marker>
  );
}

interface MapViewControllerProps {
  currentPosition: [number, number] | null;
  followDriver: boolean;
  activeRideId: string | null;
  initialFitPoints: Array<[number, number]>;
  onManualMapInteraction: () => void;
  overviewRequest?: number;
  isReplayMode: boolean;
  replayFitKey: string;
  replayFitPoints: LatLngTuple[];
}

function MapViewController({
  currentPosition,
  followDriver,
  activeRideId,
  initialFitPoints,
  onManualMapInteraction,
  overviewRequest = 0,
  isReplayMode,
  replayFitKey,
  replayFitPoints,
}: MapViewControllerProps) {
  const programmaticViewRef = useRef(false);
  const fittedRideIdRef = useRef<string | null>(null);
  const fittedReplayKeyRef = useRef<string>('');
  const skipNextFollowRef = useRef(false);
  const handledOverviewRequest = useRef(0);
  const map = useMapEvents({
    dragstart: onManualMapInteraction,
    zoomstart: () => {
      if (!programmaticViewRef.current) onManualMapInteraction();
    },
  });

  useEffect(() => {
    if (!isReplayMode) {
      fittedReplayKeyRef.current = '';
      return;
    }
    if (!replayFitKey || fittedReplayKeyRef.current === replayFitKey) return;
    if (replayFitPoints.length === 0) return;

    fittedReplayKeyRef.current = replayFitKey;
    programmaticViewRef.current = true;
    if (replayFitPoints.length === 1) {
      map.setView(replayFitPoints[0], 15, { animate: false });
    } else {
      map.fitBounds(replayFitPoints, {
        animate: false,
        maxZoom: 16,
        padding: [48, 48],
      });
    }
    programmaticViewRef.current = false;
  }, [isReplayMode, map, replayFitKey, replayFitPoints]);

  useEffect(() => {
    if (
      isReplayMode ||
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
  }, [activeRideId, initialFitPoints, isReplayMode, map]);

  useEffect(() => {
    if (isReplayMode || overviewRequest === handledOverviewRequest.current)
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
  }, [overviewRequest, initialFitPoints, isReplayMode, map]);

  useEffect(() => {
    if (isReplayMode) return;
    if (skipNextFollowRef.current) {
      skipNextFollowRef.current = false;
      return;
    }
    if (followDriver && currentPosition)
      map.panTo(currentPosition, { animate: false });
  }, [currentPosition, followDriver, isReplayMode, map]);

  return null;
}

function DriverTrackingMap({
  snapshot,
  breadcrumbs,
  followDriver,
  onManualMapInteraction,
  overviewRequest,
  replay = null,
}: DriverTrackingMapProps) {
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const currentPosition = snapshot.location
    ? ([snapshot.location.latitude, snapshot.location.longitude] as [
        number,
        number,
      ])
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
    () => decodeGooglePolyline(snapshot.activeRide?.routePolyline),
    [snapshot.activeRide?.routePolyline],
  );
  const breadcrumbPoints = useMemo(
    () =>
      breadcrumbs.map(
        (point) => [point.latitude, point.longitude] as [number, number],
      ),
    [breadcrumbs],
  );
  const initialFitPoints = useMemo(() => {
    if (!snapshot.activeRide) return currentPosition ? [currentPosition] : [];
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

  const isReplayMode = Boolean(replay);
  const replayFitPoints = useMemo(
    () =>
      replay ? collectReplayFitPoints(replay.rides, replay.selectedRideId) : [],
    [replay],
  );
  const replayFitKey = replay
    ? `${replay.selectedRideId ?? 'all'}:${replay.rides.map((r) => r.rideId).join(',')}:${replay.fitRequest ?? 0}`
    : '';

  return (
    <MapContainer
      center={initialCenter}
      zoom={15}
      className={`admin-driver-tracking-map admin-live-map h-full w-full ${PHONE_MAP_CONTROLS}`}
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
        isReplayMode={isReplayMode}
        replayFitKey={replayFitKey}
        replayFitPoints={replayFitPoints}
      />

      {replay ? (
        <>
          {replay.rides.map((ride) => {
            const isAllOverview = replay.selectedRideId === null;
            const isSelected = replay.selectedRideId === ride.rideId;
            const showFullHighlight = isAllOverview;
            const dimOpacity = isAllOverview ? 0.85 : isSelected ? 0.3 : 0.18;
            const rideApproach = decodePhasePoints(
              ride.approachPolyline,
              ride.approachPoints,
            );
            const rideInProgress = decodePhasePoints(
              ride.inProgressPolyline,
              ride.inProgressPoints,
            );
            const dropoffPoi =
              ride.pointsOfInterest.actualDropoff ??
              ride.pointsOfInterest.destination;
            const poiOpacity = isAllOverview || isSelected ? 1 : 0.35;

            return (
              <Fragment key={ride.rideId}>
                {rideApproach.length > 1 && (
                  <Polyline
                    positions={rideApproach}
                    pathOptions={{
                      color: PHASE_ROUTE_COLORS.approach,
                      opacity: showFullHighlight ? 0.88 : dimOpacity,
                      weight: showFullHighlight ? 4 : 3,
                    }}
                    eventHandlers={
                      replay.onSelectRide
                        ? { click: () => replay.onSelectRide?.(ride.rideId) }
                        : undefined
                    }
                  >
                    <Tooltip sticky>
                      <div className="text-xs">
                        <p className="font-medium text-foreground">
                          {ride.pickupLabel} → {ride.destinationLabel}
                        </p>
                        <p className="text-muted-foreground">
                          Acceptance → pickup ·{' '}
                          {formatRoutePhaseDistance(ride.approachDistanceMeters)}
                        </p>
                      </div>
                    </Tooltip>
                  </Polyline>
                )}

                {rideInProgress.length > 1 && (
                  <Polyline
                    positions={rideInProgress}
                    pathOptions={{
                      color: PHASE_ROUTE_COLORS.inProgress,
                      opacity: showFullHighlight ? 0.88 : dimOpacity,
                      weight: showFullHighlight ? 4 : 3,
                    }}
                    eventHandlers={
                      replay.onSelectRide
                        ? { click: () => replay.onSelectRide?.(ride.rideId) }
                        : undefined
                    }
                  >
                    <Tooltip sticky>
                      <div className="text-xs">
                        <p className="font-medium text-foreground">
                          {ride.pickupLabel} → {ride.destinationLabel}
                        </p>
                        <p className="text-muted-foreground">
                          {ride.status.toLowerCase() === 'cancelled'
                            ? 'Pickup → cancelled'
                            : 'Pickup → drop-off'}{' '}
                          ·{' '}
                          {formatRoutePhaseDistance(
                            ride.inProgressDistanceMeters,
                          )}
                        </p>
                      </div>
                    </Tooltip>
                  </Polyline>
                )}

                {(isAllOverview || isSelected) &&
                  ride.pointsOfInterest.accepted && (
                    <ReplayPoiMarker
                      kind="accepted"
                      poi={ride.pointsOfInterest.accepted}
                      fallbackTitle="Accepted"
                      fallbackTimestamp={ride.acceptedAt}
                      opacity={poiOpacity}
                    />
                  )}
                {(isAllOverview || isSelected) &&
                  ride.pointsOfInterest.pickup && (
                    <ReplayPoiMarker
                      kind="pickup"
                      poi={ride.pointsOfInterest.pickup}
                      fallbackTitle={ride.pickupLabel || 'Pickup'}
                      fallbackTimestamp={ride.pickupAt}
                      opacity={poiOpacity}
                    />
                  )}
                {(isAllOverview || isSelected) && dropoffPoi && (
                  <ReplayPoiMarker
                    kind="destination"
                    poi={dropoffPoi}
                    fallbackTitle={ride.destinationLabel || 'Destination'}
                    fallbackTimestamp={ride.endedAt}
                    opacity={poiOpacity}
                  />
                )}
                {(isAllOverview || isSelected) &&
                  ride.pointsOfInterest.cancelled && (
                    <ReplayPoiMarker
                      kind="cancelled"
                      poi={ride.pointsOfInterest.cancelled}
                      fallbackTitle="Cancelled"
                      fallbackTimestamp={ride.endedAt}
                      opacity={poiOpacity}
                    />
                  )}
              </Fragment>
            );
          })}

          {replay.selectedRideId && replay.approachTravelled.length > 1 && (
            <Polyline
              positions={replay.approachTravelled}
              pathOptions={{
                color: PHASE_ROUTE_COLORS.approach,
                opacity: 0.95,
                weight: 5,
              }}
            />
          )}

          {replay.selectedRideId && replay.inProgressTravelled.length > 1 && (
            <Polyline
              positions={replay.inProgressTravelled}
              pathOptions={{
                color: PHASE_ROUTE_COLORS.inProgress,
                opacity: 0.95,
                weight: 5,
              }}
            />
          )}

          {replay.selectedRideId && replay.currentFrame && (
            <Marker
              position={[
                replay.currentFrame.latitude,
                replay.currentFrame.longitude,
              ]}
              icon={createReplayDriverIcon(replay.currentFrame.heading)}
              keyboard
              riseOnHover
              zIndexOffset={2_500}
              title={`Replay position — ${formatReplaySpeed(replay.currentFrame.speedKmh)}`}
              alt="Replay driver position"
            >
              <Tooltip
                direction="top"
                offset={[0, -22]}
                opacity={1}
              >
                <div className="space-y-0.5 text-xs">
                  <p className="font-medium text-foreground">
                    {replay.currentFrame.phase === 'approach'
                      ? 'Approach phase'
                      : 'In-progress phase'}
                  </p>
                  <p className="text-muted-foreground">
                    Speed: {formatReplaySpeed(replay.currentFrame.speedKmh)}
                  </p>
                  <p className="font-mono text-muted-foreground">
                    {formatReplayTimestamp(replay.currentFrame.recordedAt)}
                  </p>
                </div>
              </Tooltip>
            </Marker>
          )}
        </>
      ) : (
        <>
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
                  <p className="font-medium text-foreground">Pickup</p>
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
                  <p className="font-medium text-foreground">Destination</p>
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
                <p className="font-medium text-foreground">
                  {snapshot.driver.displayName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatStatus(snapshot.driver.operationalState)} ·{' '}
                  {formatStatus(snapshot.driver.status)}
                </p>
              </Tooltip>
            </Marker>
          )}
        </>
      )}
    </MapContainer>
  );
}

export default memo(DriverTrackingMap);
