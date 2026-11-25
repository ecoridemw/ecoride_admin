import { describe, expect, it, vi } from 'vitest';
import {
  base64UrlToBytes,
  browserPushFailureNotice,
  BrowserPushPermissionError,
  disableBrowserPush,
  dropBrowserPushOnLogout,
  enableBrowserPush,
  isPushEndpointRejected,
  isSameApplicationServerKey,
  readBrowserPushState,
  readOpenConversationPath,
  resyncBrowserPush,
  toPushSubscribeRequest,
  type BrowserPushApi,
  type BrowserPushEnvironment,
  type PushRegistrationLike,
  type PushSubscriptionLike,
} from './browser-push';
import { LiveChatRequestError } from './client';

// 65-byte uncompressed P-256 point, base64url, like a real VAPID public key.
const PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const OTHER_KEY =
  'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';

function fakeSubscription(
  endpoint = 'https://fcm.googleapis.com/fcm/send/abc',
  key = PUBLIC_KEY,
) {
  const subscription: PushSubscriptionLike & { unsubscribed: boolean } = {
    endpoint,
    unsubscribed: false,
    options: { applicationServerKey: base64UrlToBytes(key).buffer },
    toJSON: () => ({
      endpoint,
      expirationTime: null,
      keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
    }),
    unsubscribe: vi.fn(async () => {
      subscription.unsubscribed = true;
      return true;
    }),
  };
  return subscription;
}

function fakeBrowser({
  permission = 'default' as NotificationPermission,
  answer = 'granted' as NotificationPermission,
  registered = false,
  subscription = null as ReturnType<typeof fakeSubscription> | null,
  isSupported = true,
} = {}) {
  let current = permission;
  let isRegistered = registered;
  let active = subscription;
  const subscribe = vi.fn(async () => {
    active = fakeSubscription();
    return active;
  });
  const registration: PushRegistrationLike = {
    pushManager: {
      getSubscription: async () =>
        active && !active.unsubscribed ? active : null,
      subscribe,
    },
  };
  const requestPermission = vi.fn(async () => {
    current = answer;
    return answer;
  });
  const register = vi.fn(async () => {
    isRegistered = true;
    return registration;
  });
  const env: BrowserPushEnvironment = {
    isSupported,
    getPermission: () => current,
    requestPermission,
    register,
    getRegistration: async () => (isRegistered ? registration : undefined),
  };
  return { env, requestPermission, register, subscribe, active: () => active };
}

function fakeApi(overrides: Partial<Record<keyof BrowserPushApi, unknown>> = {}) {
  return {
    getPushPublicKey: vi.fn(async () => ({ publicKey: PUBLIC_KEY })),
    subscribePush: vi.fn(async () => ({ subscribed: true })),
    unsubscribePush: vi.fn(async () => ({ subscribed: false })),
    ...overrides,
  } as unknown as BrowserPushApi & {
    getPushPublicKey: ReturnType<typeof vi.fn>;
    subscribePush: ReturnType<typeof vi.fn>;
    unsubscribePush: ReturnType<typeof vi.fn>;
  };
}

const endpointRejected = () =>
  new LiveChatRequestError('endpoint is not a known push service.', 400, {
    code: 'bad_request',
    field: 'endpoint',
  });

describe('pure helpers', () => {
  it('decodes a base64url VAPID key to its 65 raw bytes', () => {
    const bytes = base64UrlToBytes(PUBLIC_KEY);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(0x04);
  });

  it('compares a subscription key with the current one', () => {
    const key = base64UrlToBytes(PUBLIC_KEY);
    expect(isSameApplicationServerKey(key.buffer, key)).toBe(true);
    expect(
      isSameApplicationServerKey(base64UrlToBytes(OTHER_KEY).buffer, key),
    ).toBe(false);
    expect(isSameApplicationServerKey(null, key)).toBe(false);
    expect(isSameApplicationServerKey(undefined, key)).toBe(false);
  });

  it('builds the subscribe body from PushSubscription.toJSON()', () => {
    expect(
      toPushSubscribeRequest({
        endpoint: 'https://push.test/1',
        expirationTime: 1700000000000,
        keys: { p256dh: 'p', auth: 'a' },
      }),
    ).toEqual({
      endpoint: 'https://push.test/1',
      keys: { p256dh: 'p', auth: 'a' },
      expirationTime: 1700000000000,
    });
    expect(
      toPushSubscribeRequest({
        endpoint: 'https://push.test/1',
        keys: { p256dh: 'p', auth: 'a' },
      }),
    ).toMatchObject({ expirationTime: null });
    expect(
      toPushSubscribeRequest({ endpoint: 'https://push.test/1', keys: {} }),
    ).toBeNull();
    expect(toPushSubscribeRequest({ keys: { p256dh: 'p', auth: 'a' } })).toBeNull();
  });

  it('recognises only a 400 on the endpoint field as an endpoint rejection', () => {
    expect(isPushEndpointRejected(endpointRejected())).toBe(true);
    expect(
      isPushEndpointRejected(
        new LiveChatRequestError('bad key', 400, { field: 'keys.p256dh' }),
      ),
    ).toBe(false);
    expect(
      isPushEndpointRejected(
        new LiveChatRequestError('down', 503, { field: 'endpoint' }),
      ),
    ).toBe(false);
    expect(isPushEndpointRejected(new Error('endpoint'))).toBe(false);
  });

  it('accepts only same-origin Live Chat paths from the service worker', () => {
    const origin = 'https://admin.test';
    expect(
      readOpenConversationPath({ type: 'live-chat.open', path: '/live-chat?c=c1' }, origin),
    ).toBe('/live-chat?c=c1');
    expect(
      readOpenConversationPath({ type: 'live-chat.open', path: '/live-chat' }, origin),
    ).toBe('/live-chat');
    for (const path of [
      '//evil.test/live-chat',
      'https://evil.test/live-chat?c=c1',
      '/settings',
      'live-chat',
      42,
    ]) {
      expect(readOpenConversationPath({ type: 'live-chat.open', path }, origin)).toBeNull();
    }
    expect(readOpenConversationPath({ type: 'other', path: '/live-chat' }, origin)).toBeNull();
    expect(readOpenConversationPath(null, origin)).toBeNull();
  });
});

describe('failure notices', () => {
  it('replaces the Worker text for a rejected endpoint with app copy', () => {
    const notice = browserPushFailureNotice(endpointRejected(), 'enable');
    expect(notice.title).toBe('Notifications not available');
    expect(notice.description).not.toContain('endpoint is not');
    expect(notice.description).toContain('push service is not supported');
  });

  it('never shows raw exception text', () => {
    expect(
      browserPushFailureNotice(new TypeError('x is undefined'), 'enable').description,
    ).toBe('Notifications could not be turned on. Try again.');
    expect(
      browserPushFailureNotice(new DOMException('AbortError'), 'disable').description,
    ).toBe('Notifications could not be turned off. Try again.');
  });
});

describe('readBrowserPushState', () => {
  it('maps support, permission and subscription to the control state', async () => {
    expect(await readBrowserPushState(fakeBrowser({ isSupported: false }).env)).toBe('unsupported');
    expect(await readBrowserPushState(fakeBrowser({ permission: 'denied' }).env)).toBe('blocked');
    expect(await readBrowserPushState(fakeBrowser().env)).toBe('off');
    expect(
      await readBrowserPushState(fakeBrowser({ permission: 'granted', registered: true }).env),
    ).toBe('off');
    expect(
      await readBrowserPushState(
        fakeBrowser({ permission: 'granted', registered: true, subscription: fakeSubscription() }).env,
      ),
    ).toBe('on');
  });
});

describe('enableBrowserPush', () => {
  it('asks permission first, then registers, subscribes and posts to the Worker', async () => {
    const browser = fakeBrowser();
    const api = fakeApi();

    await expect(enableBrowserPush(browser.env, api)).resolves.toBe('on');

    expect(browser.requestPermission).toHaveBeenCalledOnce();
    expect(browser.register).toHaveBeenCalledWith('/sw.js', '/');
    const [options] = browser.subscribe.mock.calls[0] as unknown as [
      { userVisibleOnly: boolean; applicationServerKey: Uint8Array },
    ];
    expect(options.userVisibleOnly).toBe(true);
    expect(options.applicationServerKey).toEqual(base64UrlToBytes(PUBLIC_KEY));
    expect(api.subscribePush).toHaveBeenCalledWith({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
      expirationTime: null,
    });
  });

  it('requests permission synchronously, before any await', () => {
    const browser = fakeBrowser();
    void enableBrowserPush(browser.env, fakeApi()).catch(() => undefined);
    expect(browser.requestPermission).toHaveBeenCalledOnce();
  });

  it('registers nothing when permission is refused', async () => {
    const browser = fakeBrowser({ answer: 'denied' });
    const api = fakeApi();

    await expect(enableBrowserPush(browser.env, api)).rejects.toBeInstanceOf(
      BrowserPushPermissionError,
    );
    expect(browser.register).not.toHaveBeenCalled();
    expect(api.getPushPublicKey).not.toHaveBeenCalled();
  });

  it('replaces a subscription made with another VAPID key', async () => {
    const stale = fakeSubscription('https://fcm.googleapis.com/fcm/send/old', OTHER_KEY);
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: stale });

    await enableBrowserPush(browser.env, fakeApi());

    expect(stale.unsubscribe).toHaveBeenCalled();
    expect(browser.subscribe).toHaveBeenCalledOnce();
  });

  it('reuses a subscription made with the same key', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });

    await enableBrowserPush(browser.env, fakeApi());

    expect(browser.requestPermission).not.toHaveBeenCalled();
    expect(browser.subscribe).not.toHaveBeenCalled();
    expect(existing.unsubscribe).not.toHaveBeenCalled();
  });

  it('drops the browser subscription when the Worker refuses it', async () => {
    const browser = fakeBrowser();
    const api = fakeApi({ subscribePush: vi.fn(async () => Promise.reject(endpointRejected())) });

    await expect(enableBrowserPush(browser.env, api)).rejects.toSatisfy(isPushEndpointRejected);
    expect(browser.active()?.unsubscribed).toBe(true);
    expect(await readBrowserPushState(browser.env)).toBe('off');
  });
});

describe('disableBrowserPush', () => {
  it('deletes the Worker row and unsubscribes the browser', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi();

    await expect(disableBrowserPush(browser.env, api)).resolves.toBe('off');
    expect(api.unsubscribePush).toHaveBeenCalledWith(existing.endpoint);
    expect(existing.unsubscribed).toBe(true);
  });

  it('still unsubscribes the browser when the Worker call fails', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi({ unsubscribePush: vi.fn(async () => Promise.reject(new Error('offline'))) });

    await expect(disableBrowserPush(browser.env, api)).resolves.toBe('off');
    expect(existing.unsubscribed).toBe(true);
  });
});

describe('resyncBrowserPush', () => {
  it('re-posts an existing subscription without prompting or registering', async () => {
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: fakeSubscription() });
    const api = fakeApi();

    await expect(resyncBrowserPush(browser.env, api)).resolves.toBe('on');
    expect(api.subscribePush).toHaveBeenCalledOnce();
    expect(browser.requestPermission).not.toHaveBeenCalled();
    expect(browser.register).not.toHaveBeenCalled();
  });

  it('does nothing until the admin has opted in', async () => {
    for (const options of [
      {},
      { permission: 'granted' as const },
      { permission: 'granted' as const, registered: true },
      { permission: 'denied' as const },
    ]) {
      const browser = fakeBrowser(options);
      const api = fakeApi();
      await resyncBrowserPush(browser.env, api);
      expect(api.subscribePush).not.toHaveBeenCalled();
      expect(browser.requestPermission).not.toHaveBeenCalled();
      expect(browser.register).not.toHaveBeenCalled();
    }
  });

  it('unsubscribes and rethrows when the Worker refuses the endpoint', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi({ subscribePush: vi.fn(async () => Promise.reject(endpointRejected())) });

    await expect(resyncBrowserPush(browser.env, api)).rejects.toSatisfy(isPushEndpointRejected);
    expect(existing.unsubscribed).toBe(true);
  });

  it('replaces a subscription made with an older VAPID key, then posts the new one', async () => {
    const stale = fakeSubscription('https://fcm.googleapis.com/fcm/send/old', OTHER_KEY);
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: stale });
    const api = fakeApi();

    await expect(resyncBrowserPush(browser.env, api)).resolves.toBe('on');

    expect(api.getPushPublicKey).toHaveBeenCalledOnce();
    expect(stale.unsubscribed).toBe(true);
    expect(browser.subscribe).toHaveBeenCalledOnce();
    const [options] = browser.subscribe.mock.calls[0] as unknown as [
      { userVisibleOnly: boolean; applicationServerKey: Uint8Array },
    ];
    expect(options).toEqual({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(PUBLIC_KEY),
    });
    expect(api.subscribePush).toHaveBeenCalledOnce();
    expect(api.subscribePush.mock.calls[0][0].endpoint).toBe(
      'https://fcm.googleapis.com/fcm/send/abc',
    );
    expect(browser.requestPermission).not.toHaveBeenCalled();
    expect(browser.register).not.toHaveBeenCalled();
  });

  it('keeps a subscription made with the current key', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi();

    await resyncBrowserPush(browser.env, api);

    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(browser.subscribe).not.toHaveBeenCalled();
    expect(api.subscribePush.mock.calls[0][0].endpoint).toBe(existing.endpoint);
  });

  it('posts nothing when the current key cannot be read', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi({
      getPushPublicKey: vi.fn(async () => Promise.reject(new LiveChatRequestError('Down.', 503))),
    });

    await expect(resyncBrowserPush(browser.env, api)).rejects.toBeInstanceOf(LiveChatRequestError);
    expect(api.subscribePush).not.toHaveBeenCalled();
    expect(existing.unsubscribed).toBe(false);
  });

  it('keeps the subscription on a transient failure', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi({
      subscribePush: vi.fn(async () =>
        Promise.reject(new LiveChatRequestError('Try again.', 503)),
      ),
    });

    await expect(resyncBrowserPush(browser.env, api)).rejects.toBeInstanceOf(LiveChatRequestError);
    expect(existing.unsubscribed).toBe(false);
  });
});

describe('dropBrowserPushOnLogout', () => {
  it('deletes the Worker row with the chat token left, then unsubscribes', async () => {
    const existing = fakeSubscription();
    const browser = fakeBrowser({ permission: 'granted', registered: true, subscription: existing });
    const api = fakeApi();

    await dropBrowserPushOnLogout(browser.env, api);

    expect(api.unsubscribePush).toHaveBeenCalledWith(existing.endpoint);
    expect(existing.unsubscribed).toBe(true);
    expect(browser.register).not.toHaveBeenCalled();
  });

  it('still unsubscribes the browser without a token or when the Worker fails', async () => {
    const withoutToken = fakeSubscription();
    await dropBrowserPushOnLogout(
      fakeBrowser({ permission: 'granted', registered: true, subscription: withoutToken }).env,
      null,
    );
    expect(withoutToken.unsubscribed).toBe(true);

    const workerDown = fakeSubscription();
    const api = fakeApi({ unsubscribePush: vi.fn(async () => Promise.reject(new Error('offline'))) });
    await dropBrowserPushOnLogout(
      fakeBrowser({ permission: 'granted', registered: true, subscription: workerDown }).env,
      api,
    );
    expect(workerDown.unsubscribed).toBe(true);
  });

  it('never throws and calls nothing when there is no subscription', async () => {
    const api = fakeApi();
    await expect(dropBrowserPushOnLogout(fakeBrowser().env, api)).resolves.toBeUndefined();
    await expect(
      dropBrowserPushOnLogout(fakeBrowser({ isSupported: false }).env, api),
    ).resolves.toBeUndefined();
    const broken = fakeBrowser();
    const failing = { ...broken.env, getRegistration: () => Promise.reject(new Error('gone')) };
    await expect(dropBrowserPushOnLogout(failing, api)).resolves.toBeUndefined();
    expect(api.unsubscribePush).not.toHaveBeenCalled();

    const stuck = fakeSubscription();
    stuck.unsubscribe = vi.fn(async () => Promise.reject(new Error('busy')));
    await expect(
      dropBrowserPushOnLogout(
        fakeBrowser({ permission: 'granted', registered: true, subscription: stuck }).env,
        api,
      ),
    ).resolves.toBeUndefined();
  });
});
