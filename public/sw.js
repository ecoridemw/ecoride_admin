/* Ecoride admin service worker: Live Chat Web Push only.
 *
 * Registered by the Live Chat page after the admin turns notifications on
 * (src/live-chat/browser-push.ts). It caches nothing and serves no fetches.
 * Served from /sw.js with `Cache-Control: no-cache` (nginx.conf, Dockerfile,
 * vercel.json, public/_headers) so a release reaches browsers at once.
 *
 * The push data is the Worker's `PushMessagePayload`
 * (workers/live-chat/src/contract.ts): type, conversationId, messageId,
 * senderName and preview. A click opens `/live-chat?c=<conversationId>`.
 */

const CONVERSATION_PATH = '/live-chat';
const CONVERSATION_PARAM = 'c';
/** Posted to an open tab so the app can route without a reload. */
const OPEN_MESSAGE_TYPE = 'live-chat.open';
const FALLBACK_TITLE = 'New Live Chat message';
const ICON = '/ecoride-128.png';
const ID_MAX_LENGTH = 128;
const TEXT_MAX_LENGTH = 300;

function readText(source, key, maxLength) {
  const value = source[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' || trimmed.length > maxLength ? null : trimmed;
}

/** The push data as a Live Chat message payload, or null when it is not one. */
function parsePushPayload(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.type !== 'message.created') return null;
  const conversationId = readText(data, 'conversationId', ID_MAX_LENGTH);
  const messageId = readText(data, 'messageId', ID_MAX_LENGTH);
  if (conversationId === null || messageId === null) return null;
  return {
    type: 'message.created',
    conversationId,
    messageId,
    senderName: readText(data, 'senderName', TEXT_MAX_LENGTH) ?? 'An admin',
    preview: readText(data, 'preview', TEXT_MAX_LENGTH) ?? '',
  };
}

/** `/live-chat?c=<id>`, or `/live-chat` without an id. Same-origin path. */
function conversationPath(conversationId) {
  if (!conversationId) return CONVERSATION_PATH;
  const params = new URLSearchParams({ [CONVERSATION_PARAM]: conversationId });
  return `${CONVERSATION_PATH}?${params.toString()}`;
}

/** True when `clientUrl` is a Live Chat page of this origin, on any conversation. */
function isLiveChatUrl(clientUrl) {
  try {
    const url = new URL(clientUrl);
    return url.origin === self.location.origin && url.pathname.replace(/\/+$/, '') === CONVERSATION_PATH;
  } catch {
    return false;
  }
}

/** True when `clientUrl` is this origin's Live Chat page open on `conversationId`. */
function isShowingConversation(clientUrl, conversationId, origin) {
  let url;
  try {
    url = new URL(clientUrl);
  } catch {
    return false;
  }
  return (
    url.origin === origin &&
    url.pathname.replace(/\/+$/, '') === CONVERSATION_PATH &&
    url.searchParams.get(CONVERSATION_PARAM) === conversationId
  );
}

function readPushData(event) {
  if (!event.data) return null;
  try {
    return event.data.json();
  } catch {
    return null;
  }
}

function windowClients() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
}

async function handlePush(event) {
  const payload = parsePushPayload(readPushData(event));
  const origin = self.location.origin;

  if (payload !== null) {
    // The admin is already reading this conversation in a focused tab; the
    // thread shows the message live. Chrome needs no notification while a
    // tab of the origin is focused.
    const clients = await windowClients();
    if (clients.some((client) => client.focused && isShowingConversation(client.url, payload.conversationId, origin))) {
      return;
    }
  }

  // Every other push must show a notification (`userVisibleOnly: true`).
  const conversationId = payload === null ? null : payload.conversationId;
  await self.registration.showNotification(payload === null ? FALLBACK_TITLE : payload.senderName, {
    body: payload === null ? '' : payload.preview,
    icon: ICON,
    // One notification per conversation; a newer message replaces it.
    tag: conversationId === null ? 'live-chat' : `live-chat-${conversationId}`,
    renotify: true,
    data: { path: conversationPath(conversationId), conversationId },
  });
}

async function handleNotificationClick(event) {
  const data = event.notification.data || {};
  const conversationId = typeof data.conversationId === 'string' ? data.conversationId : null;
  const path = conversationPath(conversationId);
  const origin = self.location.origin;
  const clients = (await windowClients()).filter((client) => {
    try {
      return new URL(client.url).origin === origin;
    } catch {
      return false;
    }
  });

  // A tab already on this conversation: bring it forward.
  const showing = conversationId === null ? undefined : clients.find((client) => isShowingConversation(client.url, conversationId, origin));
  if (showing) {
    await showing.focus();
    return;
  }

  // A tab on another Live Chat conversation is signed in and runs the app's
  // listener: ask it to route there, then focus it. The focused one first.
  const onLiveChat = clients.filter((client) => isLiveChatUrl(client.url));
  const existing = onLiveChat.find((client) => client.focused) || onLiveChat[0];
  if (existing) {
    existing.postMessage({ type: OPEN_MESSAGE_TYPE, path });
    await existing.focus();
    return;
  }

  // Tabs elsewhere may be signed out (the login page) or busy with a form,
  // so open Live Chat in a new window instead of taking one of them over.
  await self.clients.openWindow(path);
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil(handlePush(event));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(handleNotificationClick(event));
});
