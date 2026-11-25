import { UserFacingError } from '../utils/user-facing-error';

/** A minted Live Chat token and the time it stops working, in epoch ms. */
export interface LiveChatSession {
  accessToken: string;
  expiresAt: number;
}

export interface LiveChatSessionTokenCacheOptions {
  /** Calls `POST /admin/live-chat/session`. */
  mint: () => Promise<{ accessToken: unknown; expiresAt: unknown }>;
  /**
   * Identifies the signed-in admin, or null when nobody is signed in. A token
   * minted for one admin is never handed to another.
   */
  getOwner: () => string | null;
  now?: () => number;
  /** How long before expiry a token stops being reused. */
  refreshMarginMs?: number;
}

/** The token lives 15 minutes; a new one is minted in its last minute. */
export const LIVE_CHAT_TOKEN_REFRESH_MARGIN_MS = 60_000;

/** How long the API says a chat token lives. */
export const LIVE_CHAT_TOKEN_LIFETIME_MS = 15 * 60_000;

/**
 * The shortest time a token is used before it is renewed. A server clock
 * that runs behind this browser makes `expiresAt` look close or past; this
 * floor stops that from turning into a tight mint loop.
 */
export const LIVE_CHAT_MIN_RENEW_DELAY_MS = 30_000;

const SIGNED_OUT_MESSAGE = 'Your session expired. Please sign in again.';

/** HTTP status of a failed request, from a `UserFacingError` or an axios error. */
export function readErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const direct = (error as { status?: unknown }).status;
  if (typeof direct === 'number') return direct;
  const response = (error as { response?: { status?: unknown } }).response;
  return typeof response?.status === 'number' ? response.status : undefined;
}

/**
 * Holds one Live Chat token in memory. The token is never written to browser
 * storage. Concurrent callers share one mint request.
 */
export function createLiveChatSessionTokenCache({
  mint,
  getOwner,
  now = Date.now,
  refreshMarginMs = LIVE_CHAT_TOKEN_REFRESH_MARGIN_MS,
}: LiveChatSessionTokenCacheOptions) {
  let cached: (LiveChatSession & { owner: string; reuseUntil: number }) | null =
    null;
  let pending: { owner: string; promise: Promise<LiveChatSession> } | null =
    null;
  // Bumped by clear(), so a mint that was in flight at logout is discarded.
  let generation = 0;

  const clear = () => {
    generation += 1;
    cached = null;
    pending = null;
  };

  const mintFor = async (
    owner: string,
    startedIn: number,
  ): Promise<LiveChatSession> => {
    const response = await mint();
    const receivedAt = now();
    const serverExpiresAt =
      typeof response.expiresAt === 'string'
        ? Date.parse(response.expiresAt)
        : Number.NaN;
    if (
      typeof response.accessToken !== 'string' ||
      response.accessToken.length === 0 ||
      !Number.isFinite(serverExpiresAt)
    ) {
      throw new UserFacingError('Live Chat could not start. Please try again.');
    }
    if (startedIn !== generation || getOwner() !== owner) {
      throw new UserFacingError(SIGNED_OUT_MESSAGE, 401);
    }
    // The server's clock may run ahead of this browser's. The token cannot
    // outlive its known lifetime counted from when it arrived here.
    const expiresAt = Math.min(
      serverExpiresAt,
      receivedAt + LIVE_CHAT_TOKEN_LIFETIME_MS,
    );
    const session = { accessToken: response.accessToken, expiresAt };
    cached = {
      ...session,
      owner,
      reuseUntil: Math.max(
        expiresAt - refreshMarginMs,
        receivedAt + LIVE_CHAT_MIN_RENEW_DELAY_MS,
      ),
    };
    return session;
  };

  /** Returns a usable token, minting one when none is cached or it is about to expire. */
  const getSession = async (forceRefresh = false): Promise<LiveChatSession> => {
    const owner = getOwner();
    if (owner === null) {
      clear();
      throw new UserFacingError(SIGNED_OUT_MESSAGE, 401);
    }
    if (cached !== null && cached.owner !== owner) clear();
    if (pending !== null && pending.owner !== owner) clear();

    if (!forceRefresh && cached !== null && cached.reuseUntil > now()) {
      return { accessToken: cached.accessToken, expiresAt: cached.expiresAt };
    }

    if (pending === null) {
      const request = {
        owner,
        promise: mintFor(owner, generation).finally(() => {
          if (pending === request) pending = null;
        }),
      };
      pending = request;
    }
    return pending.promise;
  };

  /**
   * The cached token while it is still valid for the signed-in admin, or
   * null. Never mints, so it is safe to call while signing out.
   */
  const peekToken = (): string | null => {
    const owner = getOwner();
    if (cached === null || owner === null || cached.owner !== owner) return null;
    return cached.expiresAt > now() ? cached.accessToken : null;
  };

  return {
    getSession,
    getToken: async (forceRefresh = false) =>
      (await getSession(forceRefresh)).accessToken,
    peekToken,
    clear,
  };
}

export type LiveChatSessionTokenCache = ReturnType<
  typeof createLiveChatSessionTokenCache
>;
