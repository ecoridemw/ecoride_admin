import { useCallback, useEffect, useRef, useState } from 'react';
import { HubConnectionState } from '@microsoft/signalr';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  UserFacingError,
  getAdminDriverTrackingSnapshot,
  getUserFacingError,
} from '../api';
import { useSignalR } from '../context/signal-r-context';
import type {
  AdminDriverCoordinate,
  AdminDriverLocationUpdated,
  AdminDriverTrackingSnapshot,
  AdminDriverTrackingStateChanged,
} from '../types';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import {
  mergeAdminDriverTrackingEvent,
  parseAdminDriverLocationUpdated,
  parseAdminDriverTrackingStateChanged,
  reconcileTrackingSnapshot,
  trackingRecoveryInterval,
  trackingTransitionPending,
  validTrackingTime,
} from '../utils/admin-driver-tracking';

const MAX_BREADCRUMB_POINTS = 1_000;
const BREADCRUMB_RETENTION_MS = 30 * 60 * 1_000;

export type DriverTrackingConnectionStatus =
  'connecting' | 'live' | 'reconnecting' | 'disconnected' | 'error';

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
  if (connectionState === HubConnectionState.Reconnecting)
    return 'reconnecting';
  if (connectionState === HubConnectionState.Connected)
    return subscribed ? 'live' : 'connecting';
  if (connectionState === HubConnectionState.Connecting) return 'connecting';
  return 'disconnected';
}

export function useAdminDriverTracking(
  driverId: string | undefined,
): UseAdminDriverTrackingResult {
  const { connection, connectionState, isConnected } = useSignalR();
  const queryClient = useQueryClient();
  const pendingState = useRef<AdminDriverTrackingStateChanged | null>(null);
  const pendingEvent = useRef<AdminDriverLocationUpdated | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<DriverBreadcrumbPoint[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(
    null,
  );
  const [ignoredEventCount, setIgnoredEventCount] = useState(0);

  const subscribeRef = useRef<((refresh?: boolean) => Promise<void>) | null>(
    null,
  );

  const query = useQuery({
    queryKey: adminQueryKeys.drivers.trackingSnapshot(driverId),
    queryFn: async ({ queryKey }) => {
      const incoming = await getAdminDriverTrackingSnapshot(driverId ?? '');
      if (incoming.driver.driverId !== driverId) {
        throw new UserFacingError('Driver tracking could not be verified.');
      }
      const previous =
        queryClient.getQueryData<AdminDriverTrackingSnapshot>(queryKey);
      const recovered = reconcileTrackingSnapshot(previous, incoming);
      const now = Date.now();
      const transition = pendingState.current;
      if (
        transition &&
        transition.driverId === driverId &&
        !trackingTransitionPending(incoming, transition, now)
      )
        pendingState.current = null;

      const pending = pendingEvent.current;
      if (!pending || pending.driverId !== driverId) return recovered;
      if (
        trackingTransitionPending(
          incoming,
          {
            driverId: pending.driverId,
            activeRideId: pending.rideId,
            timestamp: pending.timestamp,
          },
          now,
        )
      )
        return recovered;
      pendingEvent.current = null;
      return mergeAdminDriverTrackingEvent(recovered, pending) ?? recovered;
    },
    refetchInterval: ({ state }) =>
      trackingRecoveryInterval(
        state.data,
        Date.now(),
        pendingEvent.current?.driverId === driverId ||
          pendingState.current?.driverId === driverId,
      ),
    enabled: Boolean(driverId),
    staleTime: 30_000,
    retry: shouldRetryAdminQuery,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    pendingState.current = null;
    pendingEvent.current = null;
    setBreadcrumbs([]);
    setSubscribed(false);
    setSubscriptionError(null);
    setIgnoredEventCount(0);
  }, [driverId]);

  const activeRideId = query.data?.activeRide?.rideId;
  useEffect(() => {
    setBreadcrumbs([]);
  }, [activeRideId]);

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

      const key = adminQueryKeys.drivers.trackingSnapshot(driverId);
      const snapshot =
        queryClient.getQueryData<AdminDriverTrackingSnapshot>(key);
      const now = Date.now();
      const timestamp = validTrackingTime(event.timestamp, now);
      if (timestamp === null) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }
      if (!snapshot || (snapshot.activeRide?.rideId ?? null) !== event.rideId) {
        // Confirm a transition before showing a different ride's coordinates.
        const generated = validTrackingTime(snapshot?.generatedAtUtc, now);
        if (generated !== null && timestamp <= generated) {
          setIgnoredEventCount((count) => count + 1);
          return;
        }
        const pending = pendingEvent.current;
        if (!pending || timestamp > Date.parse(pending.timestamp)) {
          pendingEvent.current = event;
          if (!pending || pending.rideId !== event.rideId)
            void query.refetch({ cancelRefetch: false });
        }
        return;
      }
      const next = mergeAdminDriverTrackingEvent(snapshot, event);
      if (!next || next === snapshot) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }
      queryClient.setQueryData(key, next);
      setBreadcrumbs((current) => {
        const nextPoint: DriverBreadcrumbPoint = {
          ...event.location,
          timestamp: event.timestamp,
        };

        const cutoff = timestamp - BREADCRUMB_RETENTION_MS;
        const retained = current.filter(
          (point) => Date.parse(point.timestamp) >= cutoff,
        );
        const previous = retained[retained.length - 1];
        if (
          previous &&
          previous.latitude === nextPoint.latitude &&
          previous.longitude === nextPoint.longitude
        ) {
          return retained;
        }
        return [...retained, nextPoint].slice(-MAX_BREADCRUMB_POINTS);
      });
    };

    const handleTrackingStateChanged = (payload: unknown) => {
      const event = parseAdminDriverTrackingStateChanged(payload);
      if (!event || event.driverId !== driverId) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }

      const timestamp = validTrackingTime(event.timestamp, Date.now());
      if (
        timestamp === null ||
        (pendingState.current &&
          timestamp < Date.parse(pendingState.current.timestamp))
      ) {
        setIgnoredEventCount((count) => count + 1);
        return;
      }
      pendingState.current = event;
      setBreadcrumbs([]);
      void query.refetch();
    };

    connection.on('AdminDriverLocationUpdated', handleLocationUpdated);
    connection.on(
      'AdminDriverTrackingStateChanged',
      handleTrackingStateChanged,
    );
    const subscribe = async (refresh = true) => {
      if (
        disposed ||
        subscribing ||
        connection.state !== HubConnectionState.Connected
      )
        return;
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      subscribing = true;
      try {
        await connection.invoke('SubscribeDriverTracking', driverId);
        if (!disposed) {
          setSubscribed(true);
          setSubscriptionError(null);
          // Close the snapshot/subscription gap on both first join and recovery.
          if (refresh) void query.refetch({ cancelRefetch: false });
        }
      } catch (error) {
        if (!disposed) {
          setSubscribed(false);
          setSubscriptionError(getErrorMessage(error));
          const message = error instanceof Error ? error.message : '';
          if (
            !/Forbidden|Unauthorized|not found|Invalid driver/i.test(message)
          ) {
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
      connection.off(
        'AdminDriverTrackingStateChanged',
        handleTrackingStateChanged,
      );
      setSubscribed(false);
      if (connection.state === HubConnectionState.Connected) {
        void connection
          .invoke('UnsubscribeDriverTracking', driverId)
          .catch(() => undefined);
      }
    };
  }, [connection, driverId, isConnected, query.refetch, queryClient]);

  const resync = useCallback(async () => {
    setSubscriptionError(null);
    // HTTP recovery must also work when SignalR is unavailable or stalled.
    void subscribeRef.current?.(false);
    await query.refetch({ cancelRefetch: false });
  }, [query]);

  return {
    snapshot: query.data,
    breadcrumbs,
    connectionStatus: getConnectionStatus(
      connectionState,
      subscribed,
      subscriptionError,
    ),
    subscriptionError,
    ignoredEventCount,
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    error: query.error
      ? new UserFacingError(
          getUserFacingError(
            query.error,
            'Driver tracking could not be loaded. Try again.',
          ),
        )
      : null,
    resync,
  };
}
