import { describe, expect, it, vi } from 'vitest';
import { createLiveChatSessionTokenCache } from './session-token';

const START = Date.parse('2026-11-25T10:00:00Z');
const FIFTEEN_MINUTES = 15 * 60_000;

function setup() {
  const state = { now: START, owner: 'admin-1' as string | null, minted: 0 };
  const mint = vi.fn(async () => {
    state.minted += 1;
    return {
      accessToken: `token-${state.minted}`,
      expiresAt: new Date(state.now + FIFTEEN_MINUTES).toISOString(),
    };
  });
  const cache = createLiveChatSessionTokenCache({
    mint,
    getOwner: () => state.owner,
    now: () => state.now,
  });
  return { state, mint, cache };
}

describe('createLiveChatSessionTokenCache', () => {
  it('reuses the token until the last minute before expiry', async () => {
    const { state, mint, cache } = setup();

    expect(await cache.getToken()).toBe('token-1');
    state.now = START + FIFTEEN_MINUTES - 60_001;
    expect(await cache.getToken()).toBe('token-1');
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it('mints a new token once the old one is within a minute of expiry', async () => {
    const { state, mint, cache } = setup();

    await cache.getToken();
    state.now = START + FIFTEEN_MINUTES - 60_000;
    const session = await cache.getSession();

    expect(session.accessToken).toBe('token-2');
    expect(session.expiresAt).toBe(state.now + FIFTEEN_MINUTES);
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('caps the expiry at 15 minutes after receipt when the server clock runs ahead', async () => {
    const { state, mint, cache } = setup();
    mint.mockImplementationOnce(async () => {
      // The request takes 2 s; the server clock is 5 minutes ahead.
      state.now += 2_000;
      return {
        accessToken: 'token-ahead',
        expiresAt: new Date(
          state.now + 5 * 60_000 + FIFTEEN_MINUTES,
        ).toISOString(),
      };
    });

    const session = await cache.getSession();
    expect(session.expiresAt).toBe(START + 2_000 + FIFTEEN_MINUTES);

    state.now = START + 2_000 + FIFTEEN_MINUTES - 60_001;
    expect(await cache.getToken()).toBe('token-ahead');
    state.now += 1;
    expect(await cache.getToken()).toBe('token-1');
  });

  it('reuses a token for at least 30 s when the server clock runs behind', async () => {
    const { state, mint, cache } = setup();
    mint.mockImplementationOnce(async () => ({
      accessToken: 'token-behind',
      // Already past by the browser's clock.
      expiresAt: new Date(state.now - 60_000).toISOString(),
    }));

    expect(await cache.getToken()).toBe('token-behind');
    state.now = START + 29_999;
    expect(await cache.getToken()).toBe('token-behind');
    expect(mint).toHaveBeenCalledTimes(1);

    state.now = START + 30_000;
    expect(await cache.getToken()).toBe('token-1');
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('mints a new token on a forced refresh', async () => {
    const { mint, cache } = setup();

    await cache.getToken();
    expect(await cache.getToken(true)).toBe('token-2');
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('shares one mint request between concurrent callers', async () => {
    const { mint, cache } = setup();

    const tokens = await Promise.all([cache.getToken(), cache.getToken()]);

    expect(tokens).toEqual(['token-1', 'token-1']);
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it('peeks at a valid cached token without minting', async () => {
    const { state, mint, cache } = setup();

    expect(cache.peekToken()).toBeNull();
    expect(mint).not.toHaveBeenCalled();
    await cache.getToken();
    expect(cache.peekToken()).toBe('token-1');
    state.now = START + FIFTEEN_MINUTES - 1;
    expect(cache.peekToken()).toBe('token-1');
    state.now = START + FIFTEEN_MINUTES;
    expect(cache.peekToken()).toBeNull();
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it('peeks at nothing for another admin, when signed out or after clear', async () => {
    const { state, cache } = setup();

    await cache.getToken();
    state.owner = 'admin-2';
    expect(cache.peekToken()).toBeNull();
    state.owner = null;
    expect(cache.peekToken()).toBeNull();
    state.owner = 'admin-1';
    cache.clear();
    expect(cache.peekToken()).toBeNull();
  });

  it('mints again after clear, as on logout', async () => {
    const { mint, cache } = setup();

    await cache.getToken();
    cache.clear();

    expect(await cache.getToken()).toBe('token-2');
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('discards a mint that was in flight when the cache was cleared', async () => {
    const { mint, cache } = setup();

    const inFlight = cache.getToken();
    cache.clear();

    await expect(inFlight).rejects.toMatchObject({ status: 401 });
    expect(await cache.getToken()).toBe('token-2');
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('never hands one admin a token minted for another', async () => {
    const { state, mint, cache } = setup();

    await cache.getToken();
    state.owner = 'admin-2';

    expect(await cache.getToken()).toBe('token-2');
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it('refuses without minting when nobody is signed in', async () => {
    const { state, mint, cache } = setup();
    state.owner = null;

    await expect(cache.getToken()).rejects.toMatchObject({ status: 401 });
    expect(mint).not.toHaveBeenCalled();
  });

  it('does not cache a failed mint or a malformed response', async () => {
    const { mint, cache } = setup();
    mint.mockRejectedValueOnce(new Error('network'));
    mint.mockResolvedValueOnce({ accessToken: 'x', expiresAt: 'not a date' });

    await expect(cache.getToken()).rejects.toThrow('network');
    await expect(cache.getToken()).rejects.toThrow('Live Chat could not start');
    expect(await cache.getToken()).toBe('token-1');
  });
});
