import { memo, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  Tooltip,
  useMap,
} from 'react-leaflet';
import type {
  AdminRideRouteSnapshot,
  AdminRoutePointOfInterest,
} from '../../api';
import { useDarkMode } from '../../hooks/use-dark-mode';
import { formatCoordinates, formatDate } from '../../utils/formatters';
import { getLeafletTileConfig } from '../../utils/map-tiles';
import {
  PHASE_ROUTE_COLORS,
  decodePhasePoints,
  formatRoutePhaseDistance,
  hasRenderableRouteSnapshotData,
  resolveDefaultRouteBounds,
  resolveMaxRouteBounds,
  toValidLatLng,
  type LatLngBoundsTuple,
  type LatLngTuple,
} from '../../utils/ride-route-snapshot';
import { RouteSnapshotImage } from '../route-snapshot-image';
import AdminBasemapLayer from './admin-basemap-layer';
import { PHONE_MAP_CONTROLS, markerBox } from './map-phone-classes';

type RoutePoiKind = 'accepted' | 'pickup' | 'destination' | 'cancelled';

const POI_BADGE: Record<RoutePoiKind, { symbol: string; title: string }> = {
  accepted: { symbol: 'S', title: 'Accepted (S)' },
  pickup: { symbol: 'P', title: 'Pickup (P)' },
  destination: { symbol: 'D', title: 'Drop-off (D)' },
  cancelled: { symbol: 'X', title: 'Cancelled (X)' },
};

function createRoutePoiIcon(kind: RoutePoiKind): L.DivIcon {
  const { symbol } = POI_BADGE[kind];
  const box = markerBox(30);
  return L.divIcon({
    className: `admin-route-endpoint-shell ${box.shellClass}`.trim(),
    html: `<span class="admin-route-endpoint admin-route-endpoint--${kind}" aria-hidden="true">${symbol}</span>`,
    iconAnchor: box.iconAnchor,
    iconSize: box.iconSize,
  });
}

function PoiMarker({
  kind,
  poi,
  fallbackLabel,
  fallbackTimestamp,
}: {
  kind: RoutePoiKind;
  poi: AdminRoutePointOfInterest;
  fallbackLabel: string;
  fallbackTimestamp?: string | null;
}) {
  const position = toValidLatLng(poi.latitude, poi.longitude);
  if (!position) return null;

  const title = poi.label || fallbackLabel;
  const timestamp = poi.recordedAt ?? fallbackTimestamp ?? null;

  return (
    <Marker
      position={position}
      icon={createRoutePoiIcon(kind)}
      keyboard
      zIndexOffset={kind === 'cancelled' || kind === 'accepted' ? 1_200 : 1_000}
      title={`${POI_BADGE[kind].title}: ${title}`}
      alt={`${POI_BADGE[kind].title}: ${title}`}
    >
      <Tooltip
        direction="top"
        offset={[0, -14]}
        opacity={1}
      >
        <div className="min-w-[160px] space-y-0.5 text-xs">
          <p className="font-medium text-foreground">
            {POI_BADGE[kind].title} · {title}
          </p>
          {poi.address ? (
            <p className="text-muted-foreground">{poi.address}</p>
          ) : null}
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

function RouteBoundsController({
  rideId,
  defaultBounds,
  singlePoint,
  maxBounds,
  resetRequest,
  fitAllRequest,
}: {
  rideId: string;
  defaultBounds: LatLngBoundsTuple | null;
  singlePoint: LatLngTuple | null;
  maxBounds: LatLngBoundsTuple | null;
  resetRequest: number;
  fitAllRequest: number;
}) {
  const map = useMap();
  const appliedKeyRef = useRef<string>('');
  const handledResetRef = useRef(0);
  const handledFitAllRef = useRef(0);

  useEffect(() => {
    if (!maxBounds) return;
    map.setMaxBounds(maxBounds);
  }, [map, maxBounds]);

  useEffect(() => {
    const key = `${rideId}:${JSON.stringify(defaultBounds)}:${JSON.stringify(singlePoint)}`;
    if (appliedKeyRef.current === key) return;
    appliedKeyRef.current = key;

    if (defaultBounds) {
      map.fitBounds(defaultBounds, {
        animate: false,
        maxZoom: 16,
        padding: [36, 36],
      });
    } else if (singlePoint) {
      map.setView(singlePoint, 15, { animate: false });
    }
  }, [defaultBounds, map, rideId, singlePoint]);

  useEffect(() => {
    if (resetRequest === handledResetRef.current) return;
    handledResetRef.current = resetRequest;
    if (defaultBounds) {
      map.fitBounds(defaultBounds, {
        animate: false,
        maxZoom: 16,
        padding: [36, 36],
      });
    } else if (singlePoint) {
      map.setView(singlePoint, 15, { animate: false });
    }
  }, [defaultBounds, map, resetRequest, singlePoint]);

  useEffect(() => {
    if (fitAllRequest === handledFitAllRef.current) return;
    handledFitAllRef.current = fitAllRequest;
    if (maxBounds) {
      map.fitBounds(maxBounds, {
        animate: false,
        maxZoom: 16,
        padding: [28, 28],
      });
    }
  }, [fitAllRequest, map, maxBounds]);

  return null;
}

export interface RideRouteSnapshotMapProps {
  snapshot: AdminRideRouteSnapshot;
  isLoading?: boolean;
  className?: string;
}

function RideRouteSnapshotMap({
  snapshot,
  isLoading = false,
  className = '',
}: RideRouteSnapshotMapProps) {
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const [resetRequest, setResetRequest] = useState(0);
  const [fitAllRequest, setFitAllRequest] = useState(0);

  const approachPositions = useMemo(
    () => decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints),
    [snapshot.approachPoints, snapshot.approachPolyline],
  );
  const inProgressPositions = useMemo(
    () =>
      decodePhasePoints(snapshot.inProgressPolyline, snapshot.inProgressPoints),
    [snapshot.inProgressPoints, snapshot.inProgressPolyline],
  );

  const { bounds: defaultBounds, singlePoint } = useMemo(
    () => resolveDefaultRouteBounds(snapshot),
    [snapshot],
  );
  const maxBounds = useMemo(() => resolveMaxRouteBounds(snapshot), [snapshot]);

  const initialCenter: LatLngTuple = useMemo(() => {
    if (singlePoint) return singlePoint;
    if (defaultBounds) {
      return [
        (defaultBounds[0][0] + defaultBounds[1][0]) / 2,
        (defaultBounds[0][1] + defaultBounds[1][1]) / 2,
      ];
    }
    return [-13.962, 33.779];
  }, [defaultBounds, singlePoint]);

  const hasRenderableMap = hasRenderableRouteSnapshotData(snapshot);
  if (!hasRenderableMap) {
    if (snapshot.staticSnapshotUrl) {
      return (
        <div className={className}>
          <RouteSnapshotImage
            src={snapshot.staticSnapshotUrl}
            openOnClick
            className="aspect-square w-full object-cover"
          />
        </div>
      );
    }

    if (isLoading) {
      return (
        <p className="text-xs text-muted-foreground">Loading route snapshot…</p>
      );
    }

    return (
      <p className="text-xs text-muted-foreground">
        No recorded route snapshot is available.
      </p>
    );
  }

  const { accepted, pickup, destination, actualDropoff, cancelled } =
    snapshot.pointsOfInterest;
  const dropoffPoi = actualDropoff ?? destination;
  const isCancelled = snapshot.status.toLowerCase() === 'cancelled';

  const markerLegendParts: string[] = [];
  if (accepted) markerLegendParts.push('S accepted');
  if (pickup) markerLegendParts.push('P pickup');
  if (dropoffPoi) {
    markerLegendParts.push(actualDropoff ? 'D drop-off' : 'D destination');
  }
  if (cancelled) markerLegendParts.push('X cancelled');

  const hasApproachLine = approachPositions.length > 1;
  const hasInProgressLine = inProgressPositions.length > 1;
  const hasAnyPath = hasApproachLine || hasInProgressLine;

  return (
    <div
      className={`border border-border bg-card ${className}`.trim()}
      data-ride-route-snapshot={snapshot.rideId}
    >
      <div className="relative h-72 w-full sm:h-80">
        <MapContainer
          center={initialCenter}
          zoom={14}
          maxBounds={maxBounds ?? undefined}
          maxBoundsViscosity={1.0}
          className={`admin-live-map h-full w-full ${PHONE_MAP_CONTROLS}`}
          style={{ background: tileConfig.background }}
        >
          <AdminBasemapLayer isDarkMode={isDarkMode} />
          <RouteBoundsController
            rideId={snapshot.rideId}
            defaultBounds={defaultBounds}
            singlePoint={singlePoint}
            maxBounds={maxBounds}
            resetRequest={resetRequest}
            fitAllRequest={fitAllRequest}
          />

          {hasApproachLine && (
            <Polyline
              positions={approachPositions}
              pathOptions={{
                color: PHASE_ROUTE_COLORS.approach,
                opacity: 0.9,
                weight: 4,
              }}
            >
              <Tooltip sticky>
                <span className="text-xs">
                  Acceptance → pickup ·{' '}
                  {formatRoutePhaseDistance(snapshot.approachDistanceMeters)}
                </span>
              </Tooltip>
            </Polyline>
          )}

          {hasInProgressLine && (
            <Polyline
              positions={inProgressPositions}
              pathOptions={{
                color: PHASE_ROUTE_COLORS.inProgress,
                opacity: 0.9,
                weight: 4,
              }}
            >
              <Tooltip sticky>
                <span className="text-xs">
                  {isCancelled ? 'Pickup → cancelled' : 'Pickup → drop-off'} ·{' '}
                  {formatRoutePhaseDistance(snapshot.inProgressDistanceMeters)}
                </span>
              </Tooltip>
            </Polyline>
          )}

          {accepted && (
            <PoiMarker
              kind="accepted"
              poi={accepted}
              fallbackLabel="Accepted"
              fallbackTimestamp={snapshot.timestamps.acceptedAt}
            />
          )}

          {pickup && (
            <PoiMarker
              kind="pickup"
              poi={pickup}
              fallbackLabel="Pickup"
              fallbackTimestamp={snapshot.timestamps.pickupAt}
            />
          )}

          {dropoffPoi && (
            <PoiMarker
              kind="destination"
              poi={dropoffPoi}
              fallbackLabel={actualDropoff ? 'Drop-off' : 'Destination'}
              fallbackTimestamp={snapshot.timestamps.dropoffAt}
            />
          )}

          {cancelled && (
            <PoiMarker
              kind="cancelled"
              poi={cancelled}
              fallbackLabel="Cancelled"
              fallbackTimestamp={snapshot.timestamps.cancelledAt}
            />
          )}
        </MapContainer>
      </div>

      <div className="space-y-2 border-t border-border px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span
              className="inline-block h-2 w-4"
              style={{ backgroundColor: PHASE_ROUTE_COLORS.approach }}
              aria-hidden="true"
            />
            Acceptance → pickup:{' '}
            <span className="font-mono">
              {formatRoutePhaseDistance(snapshot.approachDistanceMeters)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span
              className="inline-block h-2 w-4"
              style={{ backgroundColor: PHASE_ROUTE_COLORS.inProgress }}
              aria-hidden="true"
            />
            {isCancelled ? 'Pickup → cancelled:' : 'Pickup → drop-off:'}{' '}
            <span className="font-mono">
              {formatRoutePhaseDistance(snapshot.inProgressDistanceMeters)}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">
            {markerLegendParts.join(' · ')}
            {!hasAnyPath && !isLoading
              ? ' · no driven path was recorded'
              : ''}
            {isLoading ? ' · loading route trail…' : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => setResetRequest((value) => value + 1)}
            >
              Reset view
            </button>
            {maxBounds && (
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={() => setFitAllRequest((value) => value + 1)}
              >
                Fit all points
              </button>
            )}
            {snapshot.staticSnapshotUrl && (
              <a
                href={snapshot.staticSnapshotUrl}
                target="_blank"
                rel="noreferrer"
                referrerPolicy="no-referrer"
                className="text-blue-600 underline decoration-blue-400 underline-offset-2 dark:text-blue-400"
              >
                Static image ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(RideRouteSnapshotMap);
