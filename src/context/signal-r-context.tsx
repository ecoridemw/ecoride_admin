import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from 'react';
import * as signalR from '@microsoft/signalr';
import { useQueryClient } from '@tanstack/react-query';
import { adminQueryKeys } from '../utils/admin-query';
import { useAuth } from './auth-context';
import { getValidAdminAccessToken } from '../api';
import { createAdminInvalidationQueue } from '../utils/admin-invalidation-queue';
import { createAdminRealtimeRecovery } from '../utils/admin-realtime-recovery';

const MAX_ADMIN_NOTIFICATIONS = 100;

export type AdminNotificationSeverity =
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'high'
  | 'critical';

export interface AdminNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: AdminNotificationSeverity;
  createdAt: string;
  route?: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
}

interface DriverEvent {
  id: string;
  notificationId?: string;
  fullName?: string;
  [key: string]: unknown;
}

interface AdminNotificationEvent {
  id?: string;
  notificationId?: string;
  type?: string;
  title?: string;
  message?: string;
  severity?: AdminNotificationSeverity;
  createdAt?: string;
  route?: string;
  metadata?: Record<string, unknown>;
}

interface SignalRContextType {
  connection: signalR.HubConnection | null;
  connectionState: signalR.HubConnectionState;
  isConnected: boolean;
  notifications: AdminNotification[];
  unreadCount: number;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
}

interface AdminToast {
  title: string;
  message: string;
  /** Critical alerts (driver safety pings) stay until dismissed. */
  critical?: boolean;
}

const SignalRContext = createContext<SignalRContextType>({
  connection: null,
  connectionState: signalR.HubConnectionState.Disconnected,
  isConnected: false,
  notifications: [],
  unreadCount: 0,
  markNotificationRead: () => undefined,
  markAllNotificationsRead: () => undefined,
  clearNotifications: () => undefined,
});

export function useSignalR() {
  return useContext(SignalRContext);
}

interface SignalRProviderProps {
  children: ReactNode;
}

function stripTrailingSlash(url: string) {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

function resolveHubBaseUrl() {
  const explicit =
    import.meta.env.VITE_HUB_API_URL ||
    import.meta.env.VITE_HUB_URL;
  if (explicit) return stripTrailingSlash(explicit);

  const api = import.meta.env.VITE_API_URL;
  if (api && /^https?:\/\//i.test(api)) {
    const origin = stripTrailingSlash(api).replace(
      /\/api$/i,
      '',
    );
    return `${origin}/hubs`;
  }

  // Keep local development same-origin so Vite's /hubs proxy handles CORS and WebSockets.
  return import.meta.env.DEV
    ? '/hubs'
    : 'https://api.ecoridemw.com/hubs';
}

function buildNotificationStorageKey(userId: string) {
  return `ecoride_admin_notifications:${userId}`;
}

function createGeneratedNotificationId(
  type: string,
  entityId?: string,
) {
  return `${type}:${entityId ?? 'generic'}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

function toNotificationRecord(
  payload: AdminNotificationEvent & {
    title: string;
    message: string;
  },
): AdminNotification {
  const type = payload.type?.trim() || 'admin_activity';

  return {
    id:
      payload.notificationId?.trim() ||
      payload.id?.trim() ||
      createGeneratedNotificationId(type),
    type,
    title: payload.title.trim(),
    message: payload.message.trim(),
    severity: payload.severity ?? 'info',
    createdAt:
      payload.createdAt ?? new Date().toISOString(),
    route: payload.route,
    metadata: payload.metadata,
    isRead: false,
  };
}

function parseStoredNotifications(
  raw: string | null,
): AdminNotification[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item): item is AdminNotification => {
        return (
          typeof item?.id === 'string' &&
          typeof item?.type === 'string' &&
          typeof item?.title === 'string' &&
          typeof item?.message === 'string' &&
          typeof item?.createdAt === 'string' &&
          typeof item?.isRead === 'boolean'
        );
      })
      .slice(0, MAX_ADMIN_NOTIFICATIONS);
  } catch {
    return [];
  }
}

export function SignalRProvider({
  children,
}: SignalRProviderProps) {
  const { user } = useAuth();
  const [connection, setConnection] =
    useState<signalR.HubConnection | null>(null);
  const [connectionState, setConnectionState] =
    useState<signalR.HubConnectionState>(
      signalR.HubConnectionState.Disconnected,
    );
  const [toast, setToast] = useState<AdminToast | null>(
    null,
  );
  const [notifications, setNotifications] = useState<
    AdminNotification[]
  >([]);
  const toastTimeoutRef = useRef<number | null>(null);
  const queryClient = useQueryClient();
  const unreadCount = notifications.reduce(
    (count, notification) =>
      count + (notification.isRead ? 0 : 1),
    0,
  );

  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      return;
    }

    setNotifications(
      parseStoredNotifications(
        window.localStorage.getItem(
          buildNotificationStorageKey(user.id),
        ),
      ),
    );
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    window.localStorage.setItem(
      buildNotificationStorageKey(user.id),
      JSON.stringify(notifications),
    );
  }, [notifications, user?.id]);

  const markNotificationRead = (notificationId: string) => {
    setNotifications((current) =>
      current.map((notification) =>
        notification.id === notificationId
          ? { ...notification, isRead: true }
          : notification,
      ),
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        isRead: true,
      })),
    );
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  const showToast = (next: AdminToast) => {
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }

    setToast(next);
    if (next.critical) {
      toastTimeoutRef.current = null;
      return;
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimeoutRef.current = null;
    }, 6000);
  };

  // Set up SignalR connection
  useEffect(() => {
    if (!user?.id) return;

    const hubBaseUrl = resolveHubBaseUrl();

    const newConnection = new signalR.HubConnectionBuilder()
      .withUrl(`${hubBaseUrl}/admin`, {
        accessTokenFactory: () =>
          getValidAdminAccessToken(),
      })
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    const raiseNotification = (
      payload: AdminNotificationEvent & {
        title: string;
        message: string;
      },
      options?: { showToast?: boolean },
    ) => {
      const notification = toNotificationRecord(payload);

      setNotifications((current) => {
        const withoutDuplicate = current.filter(
          (item) => item.id !== notification.id,
        );
        return [notification, ...withoutDuplicate].slice(
          0,
          MAX_ADMIN_NOTIFICATIONS,
        );
      });

      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });

      if (options?.showToast !== false) {
        showToast({
          title: notification.title,
          message: notification.message,
          critical: notification.severity === 'critical',
        });
      }
    };

    const invalidations = createAdminInvalidationQueue(
      (queryKey) => {
        void queryClient.invalidateQueries({
          queryKey,
          refetchType: 'active',
        });
      },
    );
    const catchUp = () => invalidations.enqueue([]);
    newConnection.on(
      'AdminDataChanged',
      (payload: { domain?: string; entityId?: string }) => {
        if (!payload || typeof payload.domain !== 'string')
          return;
        const keys: Record<
          string,
          Array<readonly unknown[]>
        > = {
          messages: [adminQueryKeys.messages.all],
          criticality: [
            ['criticality'],
            adminQueryKeys.shell.all,
          ],
          rides: [
            adminQueryKeys.rideActivity.all,
            ['adminLiveRides'],
            adminQueryKeys.stats.all,
          ],
          riders: [
            adminQueryKeys.riders.all,
            adminQueryKeys.stats.all,
          ],
          drivers: [
            adminQueryKeys.drivers.all,
            adminQueryKeys.drivers.pending,
            adminQueryKeys.stats.all,
            adminQueryKeys.shell.all,
          ],
          wallets: [adminQueryKeys.wallets.all],
          disbursements: [
            ['driverDisbursements'],
            ['driverDisbursementBatches'],
            ['payChanguAccountBalance'],
            ['financeOverview'],
          ],
          promotions: [
            ['promotions'],
            ['adminSpecialRewards'],
            ['adminCreationDrafts'],
          ],
          analytics: [
            ['adminAnalytics', 'exports'],
            ['adminCreationDrafts', 'analytics'],
          ],
        };
        invalidations.enqueue(
          ...(keys[payload.domain] ?? []),
        );
      },
    );

    // Set up event handlers
    newConnection.on('JoinedAdminRoom', () => {
      // The server sends this acknowledgement before completing JoinAdminRoom.
      // Recovery owns the connected state after the invocation succeeds.
    });
    newConnection.on(
      'DriverRegistered',
      (driver: DriverEvent) => {
        raiseNotification({
          id:
            driver.notificationId?.trim() ||
            createGeneratedNotificationId(
              'driver_registered',
              driver.id,
            ),
          type: 'driver_registered',
          title: 'New driver registration',
          message: `${driver.fullName || 'A driver'} is pending approval.`,
          severity: 'info',
          route: '/pending-approvals',
        });
        invalidations.enqueue(adminQueryKeys.drivers.all);
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.pending,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'DriverApproved',
      (driver: DriverEvent) => {
        raiseNotification({
          id:
            driver.notificationId?.trim() ||
            createGeneratedNotificationId(
              'driver_approved',
              driver.id,
            ),
          type: 'driver_approved',
          title: 'Driver approved',
          message: `${driver.fullName || 'A driver'} was approved.`,
          severity: 'success',
          route: '/drivers',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.pending,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(driver.id),
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'DriverRejected',
      (driver: DriverEvent) => {
        raiseNotification({
          id:
            driver.notificationId?.trim() ||
            createGeneratedNotificationId(
              'driver_rejected',
              driver.id,
            ),
          type: 'driver_rejected',
          title: 'Driver rejected',
          message: `${driver.fullName || 'A driver'} was rejected.`,
          severity: 'warning',
          route: '/pending-approvals',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.pending,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(driver.id),
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'CorporateDriverRequestSubmitted',
      (payload: DriverEvent) => {
        raiseNotification({
          id:
            payload.notificationId?.trim() ||
            createGeneratedNotificationId(
              'corporate_request_submitted',
              payload.driverId as string | undefined,
            ),
          type: 'corporate_request_submitted',
          title: 'Corporate request submitted',
          message: `${payload.driverName || payload.fullName || 'A driver'} is waiting for corporate rides approval.`,
          severity: 'info',
          route: '/corporate',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.corporate.requests,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'CorporateDriverRequestReviewed',
      (payload: DriverEvent) => {
        raiseNotification({
          id:
            payload.notificationId?.trim() ||
            createGeneratedNotificationId(
              'corporate_request_reviewed',
              payload.driverId as string | undefined,
            ),
          type: 'corporate_request_reviewed',
          title: 'Corporate request reviewed',
          message: `${payload.driverName || payload.fullName || 'A driver'} was ${String(payload.status || 'reviewed')}.`,
          severity: String(payload.status || '')
            .toLowerCase()
            .includes('approved')
            ? 'success'
            : 'info',
          route: '/corporate',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.corporate.requests,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(
            payload.driverId as string,
          ),
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'VehicleRequestSubmitted',
      (payload: DriverEvent) => {
        raiseNotification({
          id:
            payload.notificationId?.trim() ||
            createGeneratedNotificationId(
              'vehicle_request_submitted',
              payload.driverId as string | undefined,
            ),
          type: 'vehicle_request_submitted',
          title: 'Vehicle request submitted',
          message: `${payload.driverName || payload.fullName || 'A driver'} submitted a ${String(payload.requestType || 'vehicle')} request.`,
          severity: 'info',
          route: '/pending-approvals?tab=vehicles',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.vehicles.requests,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(
            payload.driverId as string,
          ),
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'VehicleRequestReviewed',
      (payload: DriverEvent) => {
        raiseNotification({
          id:
            payload.notificationId?.trim() ||
            createGeneratedNotificationId(
              'vehicle_request_reviewed',
              payload.driverId as string | undefined,
            ),
          type: 'vehicle_request_reviewed',
          title: 'Vehicle request reviewed',
          message: `${payload.driverName || payload.fullName || 'A driver'} was ${String(payload.status || 'reviewed')}.`,
          severity: String(payload.status || '')
            .toLowerCase()
            .includes('approved')
            ? 'success'
            : 'info',
          route: '/pending-approvals?tab=vehicles',
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.vehicles.requests,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(
            payload.driverId as string,
          ),
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.shell.all,
        });
      },
    );

    newConnection.on(
      'DriverStatusChanged',
      (data: DriverEvent) => {
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.stats.all,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(data.id),
        });
      },
    );

    newConnection.on('CorporateRideChanged', () => {
      queryClient.invalidateQueries({
        queryKey: ['corporateAdmin'],
      });
    });

    newConnection.on('CalendarChanged', () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
    });

    newConnection.on(
      'AdminNotificationRaised',
      (payload: AdminNotificationEvent) => {
        if (!payload.title || !payload.message) {
          return;
        }

        raiseNotification(
          payload as AdminNotificationEvent & {
            title: string;
            message: string;
          },
        );
      },
    );

    const recovery = createAdminRealtimeRecovery(
      newConnection,
      setConnectionState,
      undefined,
      catchUp,
    );
    const recover = () => {
      catchUp();
      void recovery.recover();
    };
    const recoverWhenVisible = () => {
      if (document.visibilityState === 'visible') recover();
    };
    window.addEventListener('online', recover);
    document.addEventListener(
      'visibilitychange',
      recoverWhenVisible,
    );
    setConnection(newConnection);
    recover();

    // Cleanup on unmount
    return () => {
      window.removeEventListener('online', recover);
      document.removeEventListener(
        'visibilitychange',
        recoverWhenVisible,
      );
      invalidations.dispose();
      recovery.dispose();
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
      setConnection(null);
      setConnectionState(
        signalR.HubConnectionState.Disconnected,
      );
    };
  }, [queryClient, user?.id]);

  return (
    <SignalRContext.Provider
      value={{
        connection,
        connectionState,
        isConnected:
          connectionState ===
          signalR.HubConnectionState.Connected,
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
      }}
    >
      {children}

      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 max-w-sm"
          role={toast.critical ? 'alert' : undefined}
        >
          <div
            className={
              toast.critical
                ? 'bg-red-50 border border-red-300 rounded-lg p-4'
                : 'bg-white border border-border rounded-lg p-4'
            }
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {toast.title}
                </p>
                <p className="text-sm text-muted-foreground">
                  {toast.message}
                </p>
              </div>
              <button
                type="button"
                className="text-muted-foreground hover:text-muted-foreground"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </SignalRContext.Provider>
  );
}
