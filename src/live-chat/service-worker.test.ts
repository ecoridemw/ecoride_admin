import { describe, expect, it, vi } from 'vitest';
import SOURCE from '../../public/sw.js?raw';

// public/sw.js is plain JavaScript served as is. These tests run the real
// file against a fake service worker global and fire its events.
const ORIGIN = 'https://admin.test';

interface FakeClient {
  url: string;
  focused: boolean;
  focus: ReturnType<typeof vi.fn>;
  postMessage: ReturnType<typeof vi.fn>;
}

function client(path: string, focused = false, origin = ORIGIN): FakeClient {
  return {
    url: `${origin}${path}`,
    focused,
    focus: vi.fn(async () => undefined),
    postMessage: vi.fn(),
  };
}

function loadServiceWorker(clients: FakeClient[] = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => null);
  const matchAll = vi.fn(async () => clients);
  const self = {
    location: { origin: ORIGIN },
    registration: { showNotification },
    clients: { matchAll, openWindow, claim: vi.fn(async () => undefined) },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      listeners.set(type, listener),
  };
  // The script sees only these globals, like a worker would.
  new Function('self', 'URL', 'URLSearchParams', SOURCE)(
    self,
    URL,
    URLSearchParams,
  );

  const dispatch = async (type: string, event: Record<string, unknown>) => {
    let work: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise: Promise<unknown>) => {
        work = promise;
      },
    });
    await work;
  };
  const push = (data: unknown) =>
    dispatch('push', {
      data:
        data === undefined
          ? null
          : {
              json: () => {
                if (typeof data === 'string') return JSON.parse(data);
                return data;
              },
            },
    });
  const click = (data: unknown) => {
    const notification = { data, close: vi.fn() };
    return dispatch('notificationclick', { notification }).then(() => notification);
  };
  return { listeners, showNotification, openWindow, matchAll, push, click, self };
}

const payload = {
  type: 'message.created',
  conversationId: 'c1',
  messageId: 'm9',
  senderName: 'Chikondi Banda',
  preview: 'Can you check the Blantyre payout batch?',
};

describe('push', () => {
  it('shows one notification per conversation from the Worker payload', async () => {
    const sw = loadServiceWorker();
    await sw.push(payload);

    expect(sw.matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
    expect(sw.showNotification).toHaveBeenCalledOnce();
    const [title, options] = sw.showNotification.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(title).toBe('Chikondi Banda');
    expect(options).toMatchObject({
      body: 'Can you check the Blantyre payout batch?',
      tag: 'live-chat-c1',
      renotify: true,
      icon: '/ecoride-128.png',
    });
    expect(JSON.parse(JSON.stringify(options.data))).toEqual({
      path: '/live-chat?c=c1',
      conversationId: 'c1',
    });
  });

  it('skips the notification when a focused tab already shows the conversation', async () => {
    const sw = loadServiceWorker([client('/live-chat?c=c1', true)]);
    await sw.push(payload);
    expect(sw.showNotification).not.toHaveBeenCalled();
  });

  it('notifies when the conversation is open but not focused, or another one is focused', async () => {
    for (const clients of [
      [client('/live-chat?c=c1', false)],
      [client('/live-chat?c=c2', true)],
      [client('/rides?c=c1', true)],
      [client('/live-chat?c=c1', true, 'https://other.test')],
    ]) {
      const sw = loadServiceWorker(clients);
      await sw.push(payload);
      expect(sw.showNotification).toHaveBeenCalledOnce();
    }
  });

  it('still shows a generic notification for a payload it cannot read', async () => {
    for (const data of [undefined, { type: 'other' }, { ...payload, conversationId: '' }, '[1]']) {
      const sw = loadServiceWorker([client('/live-chat', true)]);
      await sw.push(data);
      const [title, options] = sw.showNotification.mock.calls[0] as unknown as [
        string,
        { tag: string; data: { path: string } },
      ];
      expect(title).toBe('New Live Chat message');
      expect(options.tag).toBe('live-chat');
      expect(options.data.path).toBe('/live-chat');
    }
  });

  it('shows a generic notification when the data is not JSON', async () => {
    const sw = loadServiceWorker();
    await sw.push('not json');
    const [title] = sw.showNotification.mock.calls[0] as unknown as [string];
    expect(title).toBe('New Live Chat message');
  });

  it('encodes the conversation id in the link', async () => {
    const sw = loadServiceWorker();
    await sw.push({ ...payload, conversationId: 'a b&c' });
    const [, options] = sw.showNotification.mock.calls[0] as unknown as [
      string,
      { data: { path: string } },
    ];
    expect(options.data.path).toBe('/live-chat?c=a+b%26c');
  });
});

describe('notificationclick', () => {
  const data = { path: '/live-chat?c=c1', conversationId: 'c1' };

  it('focuses a tab already on the conversation', async () => {
    const onConversation = client('/live-chat?c=c1');
    const other = client('/rides', true);
    const sw = loadServiceWorker([other, onConversation]);

    const notification = await sw.click(data);

    expect(notification.close).toHaveBeenCalled();
    expect(onConversation.focus).toHaveBeenCalled();
    expect(other.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('routes the focused Live Chat tab to the conversation and focuses it', async () => {
    const background = client('/live-chat?c=c3');
    const focused = client('/live-chat', true);
    const elsewhere = client('/rides', true);
    const sw = loadServiceWorker([elsewhere, background, focused]);

    await sw.click(data);

    expect(focused.postMessage).toHaveBeenCalledWith({
      type: 'live-chat.open',
      path: '/live-chat?c=c1',
    });
    expect(focused.focus).toHaveBeenCalled();
    expect(background.focus).not.toHaveBeenCalled();
    expect(elsewhere.postMessage).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window rather than taking over a tab outside Live Chat', async () => {
    const login = client('/login', true);
    const rides = client('/rides');
    const sw = loadServiceWorker([login, rides]);

    await sw.click(data);

    expect(sw.openWindow).toHaveBeenCalledWith('/live-chat?c=c1');
    for (const tab of [login, rides]) {
      expect(tab.focus).not.toHaveBeenCalled();
      expect(tab.postMessage).not.toHaveBeenCalled();
    }
  });

  it('uses any Live Chat tab when none is focused', async () => {
    const tab = client('/live-chat?c=c2');
    const sw = loadServiceWorker([tab]);
    await sw.click(data);
    expect(tab.postMessage).toHaveBeenCalledWith({ type: 'live-chat.open', path: '/live-chat?c=c1' });
    expect(tab.focus).toHaveBeenCalled();
  });

  it('opens a new window when no admin tab is open', async () => {
    const sw = loadServiceWorker([client('/live-chat?c=c1', true, 'https://other.test')]);
    await sw.click(data);
    expect(sw.openWindow).toHaveBeenCalledWith('/live-chat?c=c1');
  });

  it('opens Live Chat without a conversation for a generic notification', async () => {
    const sw = loadServiceWorker();
    await sw.click({ path: '/live-chat', conversationId: null });
    expect(sw.openWindow).toHaveBeenCalledWith('/live-chat');
  });

  it('ignores a path in the notification data and rebuilds it from the id', async () => {
    const sw = loadServiceWorker();
    await sw.click({ path: 'https://evil.test/', conversationId: 'c1' });
    expect(sw.openWindow).toHaveBeenCalledWith('/live-chat?c=c1');
  });
});

describe('lifecycle', () => {
  it('activates at once and claims open tabs, and caches nothing', () => {
    const sw = loadServiceWorker();
    expect([...sw.listeners.keys()].sort()).toEqual([
      'activate',
      'install',
      'notificationclick',
      'push',
    ]);
    expect(SOURCE).not.toMatch(/caches\.|addEventListener\('fetch'/);
  });
});
