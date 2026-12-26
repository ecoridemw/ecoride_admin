import { expect, it } from 'vitest';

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
  '../components/driver-disbursement-operations.tsx',
  '../context/page-refresh-context.tsx',
  '../hooks/use-admin-driver-tracking.ts',
  '../pages/settings/account-settings-page.tsx',
];

it('sends no action by itself when the network returns', () => {
  expect(sources['../main.tsx']).toContain(
    "mutations: { networkMode: 'always' }",
  );
  const waits = Object.keys(sources).filter(
    (file) =>
      !file.includes('.test.') &&
      /\b(fetchQuery|ensureQueryData|fetchInfiniteQuery)\(|await [\w.]*refetch\w*\(/i.test(
        sources[file],
      ),
  );
  // A new file here: check that it sends nothing after the wait, or give its query `networkMode: 'always'`.
  expect(waits.sort()).toEqual(CHECKED_WAITS.sort());
});
