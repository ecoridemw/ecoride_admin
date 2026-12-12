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
  AdminRideDriverRouteSegment,
  AdminRideRouteSnapshot,
} from '../../api';
import { useDarkMode } from '../../hooks/use-dark-mode';
import { formatCoordinates, formatDate } from '../../utils/formatters';
import { getLeafletTileConfig } from '../../utils/map-tiles';
import { formatDriverAttemptStatus } from '../../utils/multi-driver-ride-details';
import {
  PHASE_ROUTE_COLORS,
  approachLabel,
  decodePhasePoints,
  formatRoutePhaseDistance,
  hasRenderableRouteSnapshotData,
  normalizeRouteDriverSegments,
  resolveDefaultRouteBounds,
  resolveMaxRouteBounds,
  resolveSegmentRouteBounds,
  resolveSharedRidePoi,
  resolveSharedRideStops,
  toValidLatLng,
  type LatLngBoundsTuple,
  type LatLngTuple,
} from '../../utils/ride-route-snapshot';
import { ClickableSelectorTab } from '../clickable-selector-tabs';
import { RouteSnapshotImage } from '../route-snapshot-image';
import AdminBasemapLayer from './admin-basemap-layer';
import { PHONE_MAP_CONTROLS, markerBox } from './map-phone-classes';

type RoutePoiKind =
  | 'accepted'
  | 'pickup'
  | 'destination'
  | 'stop'
  | 'cancelled';

const POI_BADGE: Record<RoutePoiKind, { symbol: string; title: string }> = {
  accepted: { symbol: 'S', title: 'Accepted (S)' },
  pickup: { symbol: 'P', title: 'Pickup (P)' },
  destination: { symbol: 'D', title: 'Drop-off (D)' },
  stop: { symbol: '1', title: 'Stop' },
  cancelled: { symbol: 'X', title: 'Cancelled (X)' },
};

function createRoutePoiIcon(
  kind: RoutePoiKind,
  symbolOverride?: string,
): L.DivIcon {
  const symbol = symbolOverride ?? POI_BADGE[kind].symbol;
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
  symbolOverride,
  driverLabel,
  headingText,
  statusLabel,
  statusTone,
}: {
  kind: RoutePoiKind;
  poi: {
    latitude: number;
    longitude: number;
    label?: string | null;
    address?: string | null;
    recordedAt?: string | null;
  };
  fallbackLabel: string;
  fallbackTimestamp?: string | null;
  symbolOverride?: string;
  driverLabel?: string;
  headingText?: string;
  statusLabel?: string | null;
  statusTone?: 'completed' | 'pending';
}) {
  const position = toValidLatLng(poi.latitude, poi.longitude);
  if (!position) return null;

  const title = poi.label || fallbackLabel;
  const timestamp = poi.recordedAt ?? fallbackTimestamp ?? null;
  const badgeSymbol = symbolOverride ?? POI_BADGE[kind].symbol;
  const resolvedHeading =
    headingText ??
    `${symbolOverride ? `${symbolOverride} · ` : `${POI_BADGE[kind].title} · `}${title}`;
  const accessibleTitle = driverLabel
    ? `${driverLabel} · ${badgeSymbol}: ${title}`
    : headingText
      ? `${headingText}${statusLabel ? ` (${statusLabel})` : ''}`
      : `${POI_BADGE[kind].title}: ${title}`;

  return (
    <Marker
      position={position}
      icon={createRoutePoiIcon(kind, badgeSymbol)}
      keyboard
      zIndexOffset={kind === 'cancelled' || kind === 'accepted' ? 1_200 : 1_000}
      title={accessibleTitle}
      alt={accessibleTitle}
    >
      <Tooltip
        direction="top"
        offset={[0, -14]}
        opacity={1}
      >
        <div className="min-w-[160px] space-y-0.5 text-xs">
          {driverLabel ? (
            <p className="font-medium text-muted-foreground">{driverLabel}</p>
          ) : null}
          <p className="font-medium text-foreground">{resolvedHeading}</p>
          {statusLabel ? (
            <p
              className={
                statusTone === 'completed'
                  ? 'font-medium'
                  : 'text-muted-foreground'
              }
              style={
                statusTone === 'completed'
                  ? { color: 'var(--status-success-fg)' }
                  : undefined
              }
            >
              {statusLabel}
            </p>
          ) : null}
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
  fitBoundsTarget,
  resetRequest,
  fitAllRequest,
}: {
  rideId: string;
  defaultBounds: LatLngBoundsTuple | null;
  singlePoint: LatLngTuple | null;
  maxBounds: LatLngBoundsTuple | null;
  fitBoundsTarget: LatLngBoundsTuple | null;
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
    const target = fitBoundsTarget ?? maxBounds;
    if (target) {
      map.fitBounds(target, {
        animate: false,
        maxZoom: 16,
        padding: [28, 28],
      });
    }
  }, [fitAllRequest, fitBoundsTarget, map, maxBounds]);

  return null;
}

function getSegmentKey(
  segment: AdminRideDriverRouteSegment,
  index: number,
): string {
  return `${segment.sequence ?? index + 1}:${segment.driverId}`;
}

function getSegmentSequence(
  segment: AdminRideDriverRouteSegment,
  index: number,
): number {
  return typeof segment.sequence === 'number' && segment.sequence > 0
    ? segment.sequence
    : index + 1;
}

function getSegmentDriverHeading(
  segment: AdminRideDriverRouteSegment,
  index: number,
): string {
  const sequence = getSegmentSequence(segment, index);
  const name = segment.driverName?.trim() || 'Unknown driver';
  const status = formatDriverAttemptStatus(segment.status);
  return `Driver ${sequence} · ${name} (${status})`;
}

export interface RideRouteSnapshotMapProps {
  snapshot: AdminRideRouteSnapshot;
  withdrawal?: AdminRideDriverRouteSegment | null;
  isLoading?: boolean;
  className?: string;
}

function RideRouteSnapshotMap({
  snapshot,
  withdrawal,
  isLoading = false,
  className = '',
}: RideRouteSnapshotMapProps) {
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const [resetRequest, setResetRequest] = useState(0);
  const [fitAllRequest, setFitAllRequest] = useState(0);
  const [driverFilter, setDriverFilter] = useState<{
    rideId: string;
    key: string;
  }>({ rideId: snapshot.rideId, key: 'all' });

  const driverSegments = useMemo(
    () => normalizeRouteDriverSegments(snapshot),
    [snapshot],
  );
  const isMultiDriver = driverSegments.length > 1;

  const activeDriverKey = useMemo(() => {
    if (!isMultiDriver || driverFilter.rideId !== snapshot.rideId) {
      return 'all';
    }
    if (
      driverFilter.key !== 'all' &&
      driverSegments.some(
        (segment, index) => getSegmentKey(segment, index) === driverFilter.key,
      )
    ) {
      return driverFilter.key;
    }
    return 'all';
  }, [driverFilter.key, driverFilter.rideId, driverSegments, isMultiDriver, snapshot.rideId]);

  const activeSegmentIndex = useMemo(() => {
    if (!isMultiDriver || activeDriverKey === 'all') return -1;
    return driverSegments.findIndex(
      (segment, index) => getSegmentKey(segment, index) === activeDriverKey,
    );
  }, [activeDriverKey, driverSegments, isMultiDriver]);

  const activeSegment =
    activeSegmentIndex >= 0 ? driverSegments[activeSegmentIndex] : null;

  const decodedSegments = useMemo(
    () =>
      driverSegments.map((segment, index) => ({
        key: getSegmentKey(segment, index),
        sequence: getSegmentSequence(segment, index),
        index,
        segment,
        approachPositions: decodePhasePoints(
          segment.approachPolyline,
          segment.approachPoints,
        ),
        inProgressPositions: decodePhasePoints(
          segment.inProgressPolyline,
          segment.inProgressPoints,
        ),
      })),
    [driverSegments],
  );

  const visibleSegments = useMemo(() => {
    if (!isMultiDriver) return [];
    if (activeSegmentIndex >= 0) {
      const match = decodedSegments[activeSegmentIndex];
      return match ? [match] : [];
    }
    return decodedSegments;
  }, [activeSegmentIndex, decodedSegments, isMultiDriver]);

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
  const fitBoundsTarget = useMemo(() => {
    if (activeSegment) {
      return (
        resolveSegmentRouteBounds(activeSegment, snapshot.pointsOfInterest) ??
        maxBounds
      );
    }
    return maxBounds;
  }, [activeSegment, maxBounds, snapshot.pointsOfInterest]);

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

  const pickup = resolveSharedRidePoi(snapshot, 'pickup');
  const destination = resolveSharedRidePoi(snapshot, 'destination');
  const actualDropoff = resolveSharedRidePoi(snapshot, 'actualDropoff');
  const stops = resolveSharedRideStops(snapshot);
  const { accepted, cancelled } = snapshot.pointsOfInterest;
  const dropoffPoi = actualDropoff ?? destination;
  const isCancelled = snapshot.status.toLowerCase() === 'cancelled';

  const withdrawalPoint = withdrawal?.pointsOfInterest.cancelled;
  const approachTitle = activeSegment
    ? approachLabel(activeSegment.status, activeSegment.pickupAt)
    : approachLabel(
        withdrawal?.status ?? snapshot.status,
        snapshot.timestamps.pickupAt,
      );
  const showTrip = activeSegment
    ? activeSegment.inProgressDistanceMeters != null ||
      decodedSegments[activeSegmentIndex].inProgressPositions.length > 1
    : snapshot.inProgressDistanceMeters != null ||
      inProgressPositions.length > 1;

  const stopLegendLabel =
    stops.length === 1
      ? '1 stop'
      : stops.length > 1
        ? `1–${stops.length} stops`
        : null;

  const markerLegendParts: string[] = [];
  if (isMultiDriver) {
    for (const item of visibleSegments) {
      if (item.segment.pointsOfInterest?.accepted) {
        markerLegendParts.push(`S${item.sequence} accepted`);
      }
      if (item.segment.pointsOfInterest?.cancelled) {
        markerLegendParts.push(
          `X${item.sequence} ${formatDriverAttemptStatus(item.segment.status).toLowerCase()}`,
        );
      }
    }
    if (pickup) markerLegendParts.push('P pickup');
    if (stopLegendLabel) markerLegendParts.push(stopLegendLabel);
    if (dropoffPoi) {
      markerLegendParts.push(actualDropoff ? 'D drop-off' : 'D destination');
    }
  } else {
    if (accepted) markerLegendParts.push('S accepted');
    if (pickup) markerLegendParts.push('P pickup');
    if (stopLegendLabel) markerLegendParts.push(stopLegendLabel);
    if (dropoffPoi) {
      markerLegendParts.push(actualDropoff ? 'D drop-off' : 'D destination');
    }
    if (withdrawalPoint) markerLegendParts.push('W driver withdrew');
    if (cancelled) markerLegendParts.push('X ride cancelled');
  }

  const hasApproachLine = approachPositions.length > 1;
  const hasInProgressLine = inProgressPositions.length > 1;
  const hasAnyPath = isMultiDriver
    ? visibleSegments.some(
        (item) =>
          item.approachPositions.length > 1 ||
          item.inProgressPositions.length > 1,
      )
    : hasApproachLine || hasInProgressLine;

  const driverTabItems = isMultiDriver
    ? [
        { value: 'all', label: 'All drivers' },
        ...decodedSegments.map((item) => ({
          value: item.key,
          label: `Driver ${item.sequence}: ${item.segment.driverName?.trim() || 'Unknown'}`,
        })),
      ]
    : [];

  const resolvedStaticSnapshotUrl = activeSegment
    ? (activeSegment.staticSnapshotUrl ?? snapshot.staticSnapshotUrl)
    : snapshot.staticSnapshotUrl;

  return (
    <div
      className={`border border-border bg-card ${className}`.trim()}
      data-ride-route-snapshot={snapshot.rideId}
    >
      {isMultiDriver ? (
        <div className="border-b border-border px-3 pt-2 pb-1">
          <ClickableSelectorTab
            ariaLabel="Driver route filter"
            items={driverTabItems}
            activeValue={activeDriverKey}
            onChange={(value) =>
              setDriverFilter({ rideId: snapshot.rideId, key: value })
            }
          />
        </div>
      ) : null}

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
            defaultBounds={
              withdrawal ? (maxBounds ?? defaultBounds) : defaultBounds
            }
            singlePoint={singlePoint}
            maxBounds={maxBounds}
            fitBoundsTarget={fitBoundsTarget}
            resetRequest={resetRequest}
            fitAllRequest={fitAllRequest}
          />

          {isMultiDriver ? (
            <>
              {visibleSegments.map((item) => {
                const { key, sequence, index, segment } = item;
                const statusLower = segment.status.toLowerCase();
                const isEarlierOrWithdrawn =
                  activeDriverKey === 'all' &&
                  (['withdrawn', 'reassigned'].includes(statusLower) ||
                    index < driverSegments.length - 1);
                const trailOpacity = isEarlierOrWithdrawn ? 0.7 : 0.92;
                const dashArray = isEarlierOrWithdrawn ? '6 4' : undefined;
                const driverHeading = getSegmentDriverHeading(segment, index);
                const segCancelled =
                  statusLower === 'cancelled' || statusLower === 'withdrawn';
                const segAcceptedPoi = segment.pointsOfInterest?.accepted;
                const segCancelledPoi = segment.pointsOfInterest?.cancelled;

                return (
                  <div key={key}>
                    {item.approachPositions.length > 1 ? (
                      <Polyline
                        key={`${key}:approach:${isEarlierOrWithdrawn ? 'dashed' : 'solid'}`}
                        positions={item.approachPositions}
                        pathOptions={{
                          color: PHASE_ROUTE_COLORS.approach,
                          opacity: trailOpacity,
                          weight: 4,
                          dashArray,
                        }}
                      >
                        <Tooltip sticky>
                          <span className="text-xs">
                            {driverHeading} ·{' '}
                            {approachLabel(segment.status, segment.pickupAt)} ·{' '}
                            {formatRoutePhaseDistance(
                              segment.approachDistanceMeters,
                            )}
                          </span>
                        </Tooltip>
                      </Polyline>
                    ) : null}

                    {item.inProgressPositions.length > 1 ? (
                      <Polyline
                        key={`${key}:trip:${isEarlierOrWithdrawn ? 'dashed' : 'solid'}`}
                        positions={item.inProgressPositions}
                        pathOptions={{
                          color: PHASE_ROUTE_COLORS.inProgress,
                          opacity: trailOpacity,
                          weight: 4,
                          dashArray,
                        }}
                      >
                        <Tooltip sticky>
                          <span className="text-xs">
                            {driverHeading} ·{' '}
                            {segCancelled
                              ? 'Pickup → cancelled'
                              : 'Pickup → drop-off'}{' '}
                            ·{' '}
                            {formatRoutePhaseDistance(
                              segment.inProgressDistanceMeters,
                            )}
                          </span>
                        </Tooltip>
                      </Polyline>
                    ) : null}

                    {segAcceptedPoi ? (
                      <PoiMarker
                        key={`${key}:accepted`}
                        kind="accepted"
                        poi={segAcceptedPoi}
                        fallbackLabel={`Accepted (S${sequence})`}
                        fallbackTimestamp={segment.acceptedAt}
                        symbolOverride={`S${sequence}`}
                        driverLabel={driverHeading}
                      />
                    ) : null}

                    {segCancelledPoi ? (
                      <PoiMarker
                        key={`${key}:cancelled`}
                        kind="cancelled"
                        poi={{
                          ...segCancelledPoi,
                          label: formatDriverAttemptStatus(segment.status),
                        }}
                        headingText={`X${sequence} · ${formatDriverAttemptStatus(segment.status)}`}
                        fallbackLabel={formatDriverAttemptStatus(
                          segment.status,
                        )}
                        fallbackTimestamp={segment.endedAt}
                        symbolOverride={`X${sequence}`}
                        driverLabel={driverHeading}
                      />
                    ) : null}
                  </div>
                );
              })}
            </>
          ) : (
            <>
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
                      {approachTitle} ·{' '}
                      {formatRoutePhaseDistance(
                        snapshot.approachDistanceMeters,
                      )}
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
                      {isCancelled ? 'Pickup → cancelled' : 'Pickup → drop-off'}{' '}
                      ·{' '}
                      {formatRoutePhaseDistance(
                        snapshot.inProgressDistanceMeters,
                      )}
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

              {withdrawalPoint && (
                <PoiMarker
                  kind="cancelled"
                  poi={withdrawalPoint}
                  symbolOverride="W"
                  headingText="W · Driver withdrew"
                  fallbackLabel="Driver withdrew"
                  fallbackTimestamp={withdrawal.endedAt}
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
            </>
          )}

          {isMultiDriver && pickup && (
            <PoiMarker
              kind="pickup"
              poi={pickup}
              fallbackLabel="Pickup"
              fallbackTimestamp={snapshot.timestamps.pickupAt}
            />
          )}

          {isMultiDriver && dropoffPoi && (
            <PoiMarker
              kind="destination"
              poi={dropoffPoi}
              fallbackLabel={actualDropoff ? 'Drop-off' : 'Destination'}
              fallbackTimestamp={snapshot.timestamps.dropoffAt}
            />
          )}

          {stops.map((stop, index) => {
            const stopLabel = stop.label?.trim() || null;
            return (
              <PoiMarker
                key={`stop:${stop.order}:${index}`}
                kind="stop"
                poi={stop}
                fallbackLabel={`Stop ${stop.order}`}
                symbolOverride={String(stop.order)}
                headingText={
                  stopLabel
                    ? `Stop ${stop.order} · ${stopLabel}`
                    : `Stop ${stop.order}`
                }
                statusLabel={stop.isCompleted ? 'Completed' : 'Pending'}
                statusTone={stop.isCompleted ? 'completed' : 'pending'}
              />
            );
          })}
        </MapContainer>
      </div>

      <div className="space-y-2 border-t border-border px-3 py-2 text-xs">
        {isMultiDriver && !activeSegment ? (
          <div className="divide-y divide-border">
            {decodedSegments.map(({ key, index, segment, inProgressPositions: tripPts }) => {
              const segCancelled = ['cancelled', 'withdrawn'].includes(
                segment.status.toLowerCase(),
              );
              const showInProgress =
                segment.inProgressDistanceMeters != null || tripPts.length > 1;
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 first:pt-0 last:pb-0 text-foreground"
                >
                  <span className="font-medium">
                    {getSegmentDriverHeading(segment, index)}:
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-3"
                      style={{ backgroundColor: PHASE_ROUTE_COLORS.approach }}
                      aria-hidden="true"
                    />
                    {approachLabel(segment.status, segment.pickupAt)}{' '}
                    <span className="font-mono">
                      {formatRoutePhaseDistance(segment.approachDistanceMeters)}
                    </span>
                  </span>
                  {showInProgress ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-2 w-3"
                        style={{
                          backgroundColor: PHASE_ROUTE_COLORS.inProgress,
                        }}
                        aria-hidden="true"
                      />
                      {segCancelled
                        ? 'Pickup → cancelled'
                        : 'Pickup → drop-off'}{' '}
                      <span className="font-mono">
                        {formatRoutePhaseDistance(
                          segment.inProgressDistanceMeters,
                        )}
                      </span>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <span
                className="inline-block h-2 w-4"
                style={{ backgroundColor: PHASE_ROUTE_COLORS.approach }}
                aria-hidden="true"
              />
              {approachTitle}{' '}
              <span className="font-mono">
                {formatRoutePhaseDistance(
                  activeSegment
                    ? activeSegment.approachDistanceMeters
                    : snapshot.approachDistanceMeters,
                )}
              </span>
            </span>
            {showTrip && (
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <span
                  className="inline-block h-2 w-4"
                  style={{ backgroundColor: PHASE_ROUTE_COLORS.inProgress }}
                  aria-hidden="true"
                />
                {(
                  activeSegment
                    ? ['cancelled', 'withdrawn'].includes(
                        activeSegment.status.toLowerCase(),
                      )
                    : isCancelled
                )
                  ? 'Pickup → cancelled'
                  : 'Pickup → drop-off'}{' '}
                <span className="font-mono">
                  {formatRoutePhaseDistance(
                    activeSegment
                      ? activeSegment.inProgressDistanceMeters
                      : snapshot.inProgressDistanceMeters,
                  )}
                </span>
              </span>
            )}
          </div>
        )}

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
            {fitBoundsTarget && (
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={() => setFitAllRequest((value) => value + 1)}
              >
                Fit all points
              </button>
            )}
            {resolvedStaticSnapshotUrl && (
              <a
                href={resolvedStaticSnapshotUrl}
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
