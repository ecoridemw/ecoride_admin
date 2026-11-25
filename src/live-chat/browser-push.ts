import { getUserFacingError, UserFacingError } from '../utils/user-facing-error';
import { LiveChatRequestError, type LiveChatClient } from './client';
import type { PushSubscribeRequest } from './contract';

/**
 * Browser Web Push for Live Chat: the service worker at `/sw.js`, the
 * notification permission and the push subscription the Worker stores.
 *
 * Nothing here runs on page load except `resyncBrowserPush`, which only
 * re-sends a subscription the admin already made. The service worker is
 * registered, and permission requested, only by `enableBrowserPush`, which
 * must be called straight from a click.
 */

export const LIVE_CHAT_SERVICE_WORKER_URL = '/sw.js';
const SERVICE_WORKER_SCOPE = '/';
/** Posted by `/sw.js` to an open tab when a notification is clicked. */
export const OPEN_CONVERSATION_MESSAGE_TYPE = 'live-chat.open';
const LIVE_CHAT_PATH = '/live-chat';

/** `unsupported`: no Web Push here (insecure page, old browser, iOS outside a Home Screen app). */
export type BrowserPushState = 'unsupported' | 'blocked' | 'off' | 'on';

// The browser APIs this module uses, narrowed so tests can pass fakes.
export interface PushSubscriptionLike {
  readonly endpoint: string;
  readonly options?: { readonly applicationServerKey: ArrayBuffer | null };
  toJSON(): PushSubscriptionJSON;
  unsubscribe(): Promise<boolean>;
}

export interface PushRegistrationLike {
  readonly pushManager: {
    getSubscription(): Promise<PushSubscriptionLike | null>;
    subscribe(options: {
      userVisibleOnly: boolean;
      applicationServerKey: Uint8Array<ArrayBuffer>;
    }): Promise<PushSubscriptionLike>;
  };
}

export interface BrowserPushEnvironment {
  /** Web Push needs a secure context, a service worker container, `PushManager` and `Notification`. */
  readonly isSupported: boolean;
  readonly getPermission: () => NotificationPermission;
  readonly requestPermission: () => Promise<NotificationPermission>;
  readonly register: (url: string, scope: string) => Promise<PushRegistrationLike>;
  readonly getRegistration: (scope: string) => Promise<PushRegistrationLike | undefined>;
}

export type BrowserPushApi = Pick<
  LiveChatClient,
  'getPushPublicKey' | 'subscribePush' | 'unsubscribePush'
>;

/** The real browser, read when called. Unsupported browsers get a stub that does nothing. */
export function readBrowserPushEnvironment(): BrowserPushEnvironment {
  const supported =
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  if (!supported) {
    return {
      isSupported: false,
      getPermission: () => 'denied',
      requestPermission: async () => 'denied',
      register: () => Promise.reject(new Error('Web Push is not supported.')),
      getRegistration: async () => undefined,
    };
  }
  return {
    isSupported: true,
    getPermission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    register: async (url, scope) => {
      await navigator.serviceWorker.register(url, { scope });
      // `ready` resolves once the worker is active, so `pushManager` works.
      return navigator.serviceWorker.ready;
    },
    getRegistration: (scope) => navigator.serviceWorker.getRegistration(scope),
  };
}

/** Decodes a base64url VAPID key into the bytes `pushManager.subscribe` expects. */
export function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** True when a subscription was made with `key`, so it can be reused. */
export function isSameApplicationServerKey(
  current: ArrayBuffer | null | undefined,
  key: Uint8Array,
): boolean {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
}

/** The Worker's subscribe body from `PushSubscription.toJSON()`, or null when it lacks keys. */
export function toPushSubscribeRequest(
  json: PushSubscriptionJSON,
): PushSubscribeRequest | null {
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  const expirationTime =
    typeof json.expirationTime === 'number' ? json.expirationTime : null;
  return { endpoint: json.endpoint, keys: { p256dh, auth }, expirationTime };
}

/** The Worker refused the endpoint itself, for example a push service it does not allow. */
export function isPushEndpointRejected(error: unknown): boolean {
  return (
    error instanceof LiveChatRequestError &&
    error.status === 400 &&
    error.field === 'endpoint'
  );
}

/** Thrown by `enableBrowserPush` when the admin did not grant permission. */
export class BrowserPushPermissionError extends Error {
  readonly permission: NotificationPermission;

  constructor(permission: NotificationPermission) {
    super(`Notification permission is ${permission}.`);
    this.name = 'BrowserPushPermissionError';
    this.permission = permission;
  }
}

const INCOMPLETE_SUBSCRIPTION_MESSAGE =
  'This browser did not return a usable push subscription. Try again, or use another browser.';

async function currentSubscription(
  env: BrowserPushEnvironment,
): Promise<PushSubscriptionLike | null> {
  const registration = await env.getRegistration(SERVICE_WORKER_SCOPE);
  return registration ? registration.pushManager.getSubscription() : null;
}

/**
 * The registration's subscription for `key`. A subscription made with
 * another VAPID key cannot receive this Worker's pushes, so it is replaced.
 * Subscribing needs permission already granted, not a click.
 */
async function subscriptionForKey(
  registration: PushRegistrationLike,
  key: Uint8Array<ArrayBuffer>,
): Promise<PushSubscriptionLike> {
  const existing = await registration.pushManager.getSubscription();
  if (
    existing &&
    isSameApplicationServerKey(existing.options?.applicationServerKey, key)
  ) {
    return existing;
  }
  if (existing) await existing.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
}

/** What the control should show. Never prompts and never registers anything. */
export async function readBrowserPushState(
  env: BrowserPushEnvironment,
): Promise<BrowserPushState> {
  if (!env.isSupported) return 'unsupported';
  const permission = env.getPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  return (await currentSubscription(env)) ? 'on' : 'off';
}

async function sendSubscription(
  api: BrowserPushApi,
  subscription: PushSubscriptionLike,
): Promise<void> {
  const body = toPushSubscribeRequest(subscription.toJSON());
  if (body === null) throw new UserFacingError(INCOMPLETE_SUBSCRIPTION_MESSAGE);
  await api.subscribePush(body);
}

/**
 * Turns notifications on. Call it directly from a click handler: the
 * permission request is the first thing it does, before any await.
 *
 * When the Worker refuses the subscription, the browser subscription is
 * dropped again so the control and the Worker agree that push is off.
 */
export async function enableBrowserPush(
  env: BrowserPushEnvironment,
  api: BrowserPushApi,
): Promise<BrowserPushState> {
  if (!env.isSupported) return 'unsupported';
  const permission =
    env.getPermission() === 'granted' ? 'granted' : await env.requestPermission();
  if (permission !== 'granted') throw new BrowserPushPermissionError(permission);

  const { publicKey } = await api.getPushPublicKey();
  const key = base64UrlToBytes(publicKey);
  const registration = await env.register(
    LIVE_CHAT_SERVICE_WORKER_URL,
    SERVICE_WORKER_SCOPE,
  );

  const subscription = await subscriptionForKey(registration, key);

  try {
    await sendSubscription(api, subscription);
  } catch (error) {
    await subscription.unsubscribe().catch(() => false);
    throw error;
  }
  return 'on';
}

/**
 * Turns notifications off for this browser. The Worker row is deleted first;
 * if that call fails the browser subscription is still dropped, and the
 * Worker prunes the row when the push service answers 404 or 410.
 */
export async function disableBrowserPush(
  env: BrowserPushEnvironment,
  api: BrowserPushApi,
): Promise<BrowserPushState> {
  if (!env.isSupported) return 'unsupported';
  const subscription = await currentSubscription(env);
  if (subscription) {
    await api.unsubscribePush(subscription.endpoint).catch(() => undefined);
    await subscription.unsubscribe();
  }
  return readBrowserPushState(env);
}

/**
 * Re-sends this browser's subscription on every Live Chat page load. Another
 * admin can take over an endpoint row by sending the same endpoint; this puts
 * it back. Does nothing unless permission is granted and a subscription exists.
 * A subscription made with an older VAPID key is replaced first.
 *
 * When the Worker refuses the endpoint, the browser subscription is dropped
 * and the error is thrown so the page can explain it.
 */
export async function resyncBrowserPush(
  env: BrowserPushEnvironment,
  api: BrowserPushApi,
): Promise<BrowserPushState> {
  const state = await readBrowserPushState(env);
  if (state !== 'on') return state;
  const registration = await env.getRegistration(SERVICE_WORKER_SCOPE);
  if (!registration) return 'off';
  const { publicKey } = await api.getPushPublicKey();
  const subscription = await subscriptionForKey(
    registration,
    base64UrlToBytes(publicKey),
  );
  try {
    await sendSubscription(api, subscription);
  } catch (error) {
    if (isPushEndpointRejected(error)) {
      await subscription.unsubscribe().catch(() => false);
    }
    throw error;
  }
  return 'on';
}

/**
 * Signs this browser out of Live Chat push at logout, so the next admin on
 * it gets no notifications for the previous one. Best effort: `api` is null
 * when no valid chat token was left to delete the Worker row with; the
 * browser subscription is dropped either way, and the Worker prunes a row
 * whose endpoint answers 404 or 410. Never throws.
 */
export async function dropBrowserPushOnLogout(
  env: BrowserPushEnvironment,
  api: Pick<BrowserPushApi, 'unsubscribePush'> | null,
): Promise<void> {
  if (!env.isSupported) return;
  const subscription = await currentSubscription(env).catch(() => null);
  if (!subscription) return;
  if (api) await api.unsubscribePush(subscription.endpoint).catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}

export interface BrowserPushNotice {
  tone: 'error' | 'info' | 'success';
  title: string;
  description: string;
}

/**
 * Snackbar text for a failed enable, disable or resync. Never shows raw
 * exception text. A refused permission has no snackbar: the page shows the
 * blocked state as an inline notice instead.
 */
export function browserPushFailureNotice(
  error: unknown,
  action: 'enable' | 'disable',
): BrowserPushNotice {
  if (isPushEndpointRejected(error)) {
    return {
      tone: 'error',
      title: 'Notifications not available',
      description:
        "This browser's push service is not supported. Use Chrome, Edge, Firefox or Safari for Live Chat notifications.",
    };
  }
  return action === 'enable'
    ? {
        tone: 'error',
        title: 'Notifications not turned on',
        description: getUserFacingError(
          error,
          'Notifications could not be turned on. Try again.',
        ),
      }
    : {
        tone: 'error',
        title: 'Notifications not turned off',
        description: getUserFacingError(
          error,
          'Notifications could not be turned off. Try again.',
        ),
      };
}

/**
 * The in-app path from a service worker `live-chat.open` message, or null.
 * Only same-origin Live Chat paths are accepted.
 */
export function readOpenConversationPath(
  data: unknown,
  origin: string,
): string | null {
  if (data === null || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.type !== OPEN_CONVERSATION_MESSAGE_TYPE) return null;
  if (typeof record.path !== 'string' || !record.path.startsWith('/')) return null;
  let url: URL;
  try {
    url = new URL(record.path, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.pathname !== LIVE_CHAT_PATH) return null;
  return `${url.pathname}${url.search}`;
}
