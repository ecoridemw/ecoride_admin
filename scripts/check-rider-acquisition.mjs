import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true } });
try {
  const { acquisitionDays, acquisitionMatchesSelection, parseRiderAcquisitionMetrics } =
    await server.ssrLoadModule('/src/utils/rider-acquisition.ts');
  const { getAdminPeriodBounds } = await server.ssrLoadModule('/src/utils/admin-periods.ts');
  const { default: api, getRiders } = await server.ssrLoadModule('/src/api.ts');
  api.interceptors.request.clear(); // This fixture tests transport parameters, not browser auth storage.
  for (const [preset, expected] of [['today', 1], ['week', 7], ['month', 29], ['all', 0]]) {
    const bounds = getAdminPeriodBounds({ preset, from: '', to: '' }, new Date('2024-02-20T12:00:00Z'));
    assert.equal(acquisitionDays(bounds), expected);
    const request = { ...bounds, acquisitionWindowDays: expected };
    const metrics = { acquisitionMode: 'selected_period', acquisitionWindowDays: expected,
      acquisitionFromUtc: bounds.fromUtc ?? null, acquisitionToUtc: bounds.toUtc ?? null,
      recentlyAcquiredRiders: 2, recentAcquisitionPercentage: 20 };
    api.defaults.adapter = async config => {
      const url = new URL(config.url, 'http://local.test');
      assert.equal(url.searchParams.get('acquisitionWindowDays'), String(expected));
      assert.equal(url.searchParams.get('fromUtc'), bounds.fromUtc ?? null);
      assert.equal(url.searchParams.get('toUtc'), bounds.toUtc ?? null);
      return { data: { riders: [], sessionMetrics: metrics }, status: 200, statusText: 'OK', headers: {}, config };
    };
    const response = await getRiders(request);
    assert(acquisitionMatchesSelection(parseRiderAcquisitionMetrics(response.sessionMetrics), request));
    assert(!acquisitionMatchesSelection({ ...metrics, acquisitionMode: 'legacy_rolling' }, request));
    assert(!acquisitionMatchesSelection({ ...metrics, acquisitionFromUtc: '2000-01-01T00:00:00Z' }, request));
  }
  assert.equal(parseRiderAcquisitionMetrics({ acquisitionWindowDays: 7 }), undefined);
  assert.equal(parseRiderAcquisitionMetrics({ acquisitionWindowDays: '7' }), undefined);
  console.log('PASS: period days, HTTP bounds/zero serialization, response metadata, legacy and historical mismatch guards.');
} finally {
  await server.close();
}
