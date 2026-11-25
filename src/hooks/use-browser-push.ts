import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserPushFailureNotice,
  BrowserPushPermissionError,
  disableBrowserPush,
  enableBrowserPush,
  isPushEndpointRejected,
  readBrowserPushEnvironment,
  readBrowserPushState,
  resyncBrowserPush,
  type BrowserPushApi,
  type BrowserPushNotice,
  type BrowserPushState,
} from '../live-chat/browser-push';

// One re-sync at a time, so a remount (React Strict Mode in development)
// shares the call in flight instead of posting twice.
let resyncInFlight: Promise<BrowserPushState> | null = null;

function resyncOnce(
  ...args: Parameters<typeof resyncBrowserPush>
): Promise<BrowserPushState> {
  resyncInFlight ??= resyncBrowserPush(...args).finally(() => {
    resyncInFlight = null;
  });
  return resyncInFlight;
}

interface UseBrowserPushOptions {
  /** Live Chat is configured and the admin may use it. */
  enabled: boolean;
  api: BrowserPushApi;
  onNotice: (notice: BrowserPushNotice) => void;
}

/**
 * The Live Chat notification control. On mount it only reads the state and
 * re-sends an existing subscription; it never prompts or registers the
 * service worker. `enable` must be called straight from a click.
 */
export function useBrowserPush({ enabled, api, onNotice }: UseBrowserPushOptions) {
  const env = useMemo(readBrowserPushEnvironment, []);
  /** `checking` until the first read finishes. */
  const [state, setState] = useState<BrowserPushState | 'checking'>('checking');
  const [isBusy, setBusy] = useState(false);
  const noticeRef = useRef(onNotice);
  useEffect(() => {
    noticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    resyncOnce(env, api)
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(async (error: unknown) => {
        const next = await readBrowserPushState(env).catch(() => 'off' as const);
        if (cancelled) return;
        setState(next);
        // Other failures are transient; the next page load sends it again.
        if (isPushEndpointRejected(error)) {
          noticeRef.current(browserPushFailureNotice(error, 'enable'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, env, api]);

  const settle = useCallback(
    async (action: 'enable' | 'disable', run: Promise<BrowserPushState>) => {
      try {
        const next = await run;
        setState(next);
        if (next === 'on' || next === 'off') {
          noticeRef.current(
            next === 'on'
              ? {
                  tone: 'success',
                  title: 'Notifications on',
                  description:
                    'This browser will show new Live Chat messages, even when the tab is closed.',
                }
              : {
                  tone: 'success',
                  title: 'Notifications off',
                  description:
                    'This browser will no longer show Live Chat notifications.',
                },
          );
        }
      } catch (error) {
        setState(await readBrowserPushState(env).catch(() => 'off' as const));
        // A refused prompt shows as the page's blocked notice, or not at all
        // when the admin only closed it.
        if (!(error instanceof BrowserPushPermissionError)) {
          noticeRef.current(browserPushFailureNotice(error, action));
        }
      } finally {
        setBusy(false);
      }
    },
    [env],
  );

  // No await before `enableBrowserPush`: the permission prompt needs the click.
  const enable = useCallback(() => {
    setBusy(true);
    void settle('enable', enableBrowserPush(env, api));
  }, [env, api, settle]);

  const disable = useCallback(() => {
    setBusy(true);
    void settle('disable', disableBrowserPush(env, api));
  }, [env, api, settle]);

  return { state, isBusy, enable, disable };
}
