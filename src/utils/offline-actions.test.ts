import { onlineManager, QueryClient } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { adminMutationDefaults } from './admin-query';

afterEach(() => onlineManager.setOnline(true));

const sources = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/**
 * A query waits while the browser is offline. An action that waits for one is then sent by itself when the network
 * returns. We checked these files.
 */
const CHECKED_WAITS = [
  // The query has `networkMode: 'always'`.
  '../components/ride-completion-dialog.tsx',
  '../pages/user-centre/driver-detail/driver-access-tab.tsx',
  // Nothing is sent after the wait.
  '../components/calendar-task-drawer.tsx',
  '../components/case-review-controls.tsx',
  '../components/creation-drafts.tsx',
  '../components/driver-disbursement-operations.tsx',
  '../components/fare-dispute-driver-payouts.tsx',
  '../components/hotspot-heatmap.tsx',
  '../components/scheduling-panel.tsx',
  '../context/page-refresh-context.tsx',
  '../hooks/use-admin-driver-tracking.ts',
  '../pages/services/fare-dispute-new-page.tsx',
  '../pages/services/marketing-messages-page.tsx',
  '../pages/services/promotions-page.tsx',
  '../pages/settings/account-settings-page.tsx',
  '../pages/user-centre/register-driver-page.tsx',
];

/** Presses while we are disconnected, then connects again and says what started when. */
async function pressWhileDisconnected(
  mutations: { networkMode?: 'always' } | undefined,
) {
  const client = new QueryClient({ defaultOptions: { mutations } });
  client.mount();
  onlineManager.setOnline(false);
  const send = vi.fn(() =>
    onlineManager.isOnline()
      ? Promise.resolve('sent')
      : Promise.reject(new Error('Network Error')),
  );
  const end = client
    .getMutationCache()
    .build(client, { mutationFn: send })
    .execute(undefined)
    .catch((error: Error) => error.message);
  await new Promise((done) => setTimeout(done, 20));
  const whileDisconnected = send.mock.calls.length;
  onlineManager.setOnline(true);
  const result = await end;
  await new Promise((done) => setTimeout(done, 20));
  client.unmount();
  return { whileDisconnected, total: send.mock.calls.length, result };
}

it('fails at once while we are disconnected, and sends nothing after we connect again', async () => {
  expect(await pressWhileDisconnected(adminMutationDefaults)).toEqual({
    whileDisconnected: 1,
    total: 1,
    result: 'Network Error',
  });
  // Without our setting the library does send it later. This shows that the test really disconnects.
  expect(await pressWhileDisconnected(undefined)).toEqual({
    whileDisconnected: 0,
    total: 1,
    result: 'sent',
  });
});

it('sends no action by itself when the network returns', () => {
  expect(sources['../main.tsx']).toContain('mutations: adminMutationDefaults');
  const waits = Object.keys(sources).filter(
    (file) =>
      !file.includes('.test.') &&
      /\b(fetchQuery|ensureQueryData|fetchInfiniteQuery)\(|await [\w.]*(refetch\w*|invalidateQueries)\(/i.test(
        sources[file],
      ),
  );
  // A new file here: check that it sends nothing after the wait, or give its query `networkMode: 'always'`.
  expect(waits.sort()).toEqual(CHECKED_WAITS.sort());
});
