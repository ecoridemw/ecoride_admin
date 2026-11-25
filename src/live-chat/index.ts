import { createLiveChatSession, getStoredAdminUser } from '../api';
import {
  dropBrowserPushOnLogout,
  readBrowserPushEnvironment,
} from './browser-push';
import { createLiveChatClient, resolveLiveChatBaseUrl } from './client';
import { createLiveChatSessionTokenCache } from './session-token';

/**
 * The app's single Live Chat token cache and Worker client.
 *
 * `VITE_LIVE_CHAT_URL` is public: it is only the Worker's address. The chat
 * token comes from the Ecoride API at run time and stays in memory.
 */
export const liveChatSessionTokens = createLiveChatSessionTokenCache({
  mint: createLiveChatSession,
  getOwner: () => getStoredAdminUser()?.id ?? null,
});

const liveChatBaseUrl = resolveLiveChatBaseUrl(
  import.meta.env.VITE_LIVE_CHAT_URL,
);

export const liveChatClient = createLiveChatClient({
  baseUrl: liveChatBaseUrl,
  getToken: liveChatSessionTokens.getToken,
});

/**
 * Fired by `logout` in auth-context before it clears the session. The
 * listener runs synchronously inside the dispatch, so it can still read the
 * chat token; the rest runs in the background and never delays sign-out.
 */
export const ADMIN_LOGOUT_EVENT = 'admin-logout';

function dropPushForLogout() {
  const token = liveChatSessionTokens.peekToken();
  const api =
    token === null || liveChatBaseUrl === null
      ? null
      : createLiveChatClient({
          baseUrl: liveChatBaseUrl,
          getToken: async () => token,
        });
  void dropBrowserPushOnLogout(readBrowserPushEnvironment(), api);
}

if (typeof window !== 'undefined') {
  window.addEventListener('admin-auth-expired', liveChatSessionTokens.clear);
  window.addEventListener(ADMIN_LOGOUT_EVENT, dropPushForLogout);
}
