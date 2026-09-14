import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HubConnectionState } from '@microsoft/signalr';
import { useQuery } from '@tanstack/react-query';
import { getAdminDriverTrackingSnapshot } from '../api';
import { useSignalR } from '../context/signal-r-context';
import type { AdminDriverCoordinate, AdminDriverLocationUpdated, AdminDriverTrackingSnapshot } from '../types';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import { parseAdminDriverLocationUpdated, parseAdminDriverTrackingStateChanged } from '../utils/admin-driver-tracking';

const MAX_BREADCRUMB_POINTS = 1_000;
const BREADCRUMB_RETENTION_MS = 30 * 60 * 1_000;

export type DriverTrackingConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'disconnected' | 'error';

export interface DriverBreadcrumbPoint extends AdminDriverCoordinate {
  timestamp: string;
}

interface UseAdminDriverTrackingResult {
  snapshot: AdminDriverTrackingSnapshot | undefined;
  breadcrumbs: DriverBreadcrumbPoint[];
  connectionStatus: DriverTrackingConnectionStatus;
  subscriptionError: string | null;
  ignoredEventCount: number;
  isLoading: boolean;
  isRefetching: boolean;
  error: Error | null;
  resync: () => Promise<void>;
}

function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return /Forbidden|Unauthorized/i.test(message)
    ? 'You do not have access to this driver’s live tracking.'
    : 'Live tracking is temporarily unavailable. Reconnecting automatically.';
}

function getConnectionStatus(
  connectionState: HubConnectionState,
  subscribed: boolean,
  subscriptionError: string | null,
): DriverTrackingConnectionStatus {
  if (subscriptionError) return 'error';
  if (connectionState === HubConnectionState.Reconnecting) return 'reconnecting';
  if (connectionState === HubConnectionState.Connected) return subscribed ? 'live' : 'connecting';
  if (connectionState === HubConnectionState.Connecting) return 'connecting';
  return 'disconnected';
}

function mergeLiveEvent(
  snapshot: AdminDriverTrackingSnapshot | undefined,
  event: AdminDriverLocationUpdated | null,
): AdminDriverTrackingSnapshot | undefined {
  if (!snapshot || !event || snapshot.driver.driverId !== event.driverId) return snapshot;
  const snapshotTimestamp = snapshot.location?.timestamp ? Date.parse(snapshot.location.timestamp) : 0;
  if (Number.isFinite(snapshotTimestamp) && snapshotTimestamp >= Date.parse(event.timestamp)) return snapshot;

  const activeRide =
    event.rideId && snapshot.activeRide?.rideId === event.rideId
      ? {
          ...snapshot.activeRide,
          status: event.rideStatus ?? snapshot.activeRide.status,
          routePhase: event.routePhase ?? snapshot.activeRide.routePhase,
          routePolyline: event.routePolyline ?? snapshot.activeRide.routePolyline,
          etaSeconds: event.etaSeconds ?? snapshot.activeRide.etaSeconds,
          distanceMeters: event.distanceMeters ?? snapshot.activeRide.distanceMeters,
        }
      : null;

  return {
    ...snapshot,
    generatedAtUtc: event.timestamp,
    driver: {
      ...snapshot.driver,
      status: event.driverStatus,
      operationalState: event.operationalState,
    },
    location: {
      ...event.location,
      timestamp: event.timestamp,
      source: event.source,
    },
    activeRide,
  };
}

export function useAdminDriverTracking(driverId: string | undefined): UseAdminDriverTrackingResult {
  const { connection, connectionState, isConnected } = useSignalR();
  const [latestEvent, setLatestEvent] = useState<AdminDriverLocationUpdated | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<DriverBreadcrumbPoint[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);
  const [ignoredEventCount, setIgnoredEventCount] = useState(0);
  const lastTimestampRef = useRef(0);
  const activeRideIdRef = useRef<string | null>(null);
  const subscribeRef = useRef<(() => Promise<void>) | null>(null);

  const query = useQuery({
    queryKey: adminQueryKeys.drivers.trackingSnapshot(driverId),
    queryFn: () => getAdminDriverTrackingSnapshot(driverId ?? ''),
    enabled: Boolean(driverId),
    staleTime: 30_000,
    retry: shouldRetryAdminQuery,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    setLatestEvent(null);
    setBreadcrumbs([]);
    setSubscribed(false);
    setSubscriptionError(null);
    setIgnoredEventCount(0);
    lastTimestampRef.current = 0;
    activeRideIdRef.current = null;
  }, [driverId]);

  useEffect(() => {
    if (query.data) {
      const snapshotTimestamp = query.data.location?.timestamp ? Date.parse(query.data.location.timestamp) : 0;
      if (Number.isFinite(snapshotTimestamp)) {
        lastTimestampRef.current = Math.max(lastTimestampRef.current, snapshotTimestamp);
      }
      const latestEventTimestamp = latestEvent ? Date.parse(latestEvent.timestamp) : 0;
      if (!latestEvent || snapshotTimestamp >= latestEventTimestamp) {
        activeRideIdRef.current = query.data.activeRide?.rideId ?? null;
      }
    }
  }, [latestEvent, query.data]);

  useEffect(() => {
    if (!connection || !isConnected || !driverId) {
      setSubscribed(false);
      return undefined;
    }

    let disposed = false;
    let subscribing = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setSubscriptionError(null);

    const handleLocationUpdated = (payload: unknown) => {
      const event = parseAdminDriverLocationUpdated(payload);
      if (!event || event.driverId !== driverId) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }

      const timestamp = Date.parse(event.timestamp);
      if (timestamp <= lastTimestampRef.current) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }

      const rideChanged = activeRideIdRef.current !== event.rideId;
      lastTimestampRef.current = timestamp;
      activeRideIdRef.current = event.rideId;
      setLatestEvent(event);
      setBreadcrumbs((current) => {
        const nextPoint: DriverBreadcrumbPoint = { ...event.location, timestamp: event.timestamp };
        if (rideChanged) return [nextPoint];

        const cutoff = timestamp - BREADCRUMB_RETENTION_MS;
        const retained = current.filter((point) => Date.parse(point.timestamp) >= cutoff);
        const previous = retained[retained.length - 1];
        if (previous && previous.latitude === nextPoint.latitude && previous.longitude === nextPoint.longitude) {
          return retained;
        }
        return [...retained, nextPoint].slice(-MAX_BREADCRUMB_POINTS);
      });

      if (rideChanged) void query.refetch();
    };

    const handleTrackingStateChanged = (payload: unknown) => {
      const event = parseAdminDriverTrackingStateChanged(payload);
      if (!event || event.driverId !== driverId) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }

      activeRideIdRef.current = event.activeRideId;
      setLatestEvent(null);
      setBreadcrumbs([]);
      void query.refetch();
    };

    connection.on('AdminDriverLocationUpdated', handleLocationUpdated);
    connection.on('AdminDriverTrackingStateChanged', handleTrackingStateChanged);
    const subscribe = async () => {
      if (disposed || subscribing || connection.state !== HubConnectionState.Connected) return;
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      subscribing = true;
      try {
        await connection.invoke('SubscribeDriverTracking', driverId);
        if (!disposed) {
          setSubscribed(true);
          setSubscriptionError(null);
          // Close the snapshot/subscription gap on both first join and recovery.
          void query.refetch();
        }
      } catch (error) {
        if (!disposed) {
          setSubscribed(false);
          setSubscriptionError(getErrorMessage(error));
          const message = error instanceof Error ? error.message : '';
          if (!/Forbidden|Unauthorized|not found|Invalid driver/i.test(message)) {
            retryTimer = setTimeout(() => {
              void subscribe();
            }, 30_000);
          }
        }
      } finally {
        subscribing = false;
      }
    };
    subscribeRef.current = subscribe;
    void subscribe();

    return () => {
      disposed = true;
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      if (subscribeRef.current === subscribe) subscribeRef.current = null;
      connection.off('AdminDriverLocationUpdated', handleLocationUpdated);
      connection.off('AdminDriverTrackingStateChanged', handleTrackingStateChanged);
      setSubscribed(false);
      if (connection.state === HubConnectionState.Connected) {
        void connection.invoke('UnsubscribeDriverTracking', driverId).catch(() => undefined);
      }
    };
  }, [connection, driverId, isConnected, query.refetch]);

  const resync = useCallback(async () => {
    setSubscriptionError(null);
    await query.refetch();
    await subscribeRef.current?.();
  }, [query]);

  return {
    snapshot: useMemo(() => mergeLiveEvent(query.data, latestEvent), [latestEvent, query.data]),
    breadcrumbs,
    connectionStatus: getConnectionStatus(connectionState, subscribed, subscriptionError),
    subscriptionError,
    ignoredEventCount,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    error:
      query.error instanceof Error ? query.error : query.error ? new Error('Unable to load driver tracking.') : null,
    resync,
  };
}
