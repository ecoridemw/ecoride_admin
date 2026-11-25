import { createLiveChatSession, getStoredAdminUser } from '../api';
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

export const liveChatClient = createLiveChatClient({
  baseUrl: resolveLiveChatBaseUrl(import.meta.env.VITE_LIVE_CHAT_URL),
  getToken: liveChatSessionTokens.getToken,
});

if (typeof window !== 'undefined') {
  window.addEventListener('admin-auth-expired', liveChatSessionTokens.clear);
}
