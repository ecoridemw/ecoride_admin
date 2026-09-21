import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true } });
try {
  const { getAdminPeriodBounds } = await server.ssrLoadModule('/src/utils/admin-periods.ts');
  const bounds = (preset, now, from = '', to = '') => getAdminPeriodBounds({ preset, from, to }, new Date(now));
  assert.deepEqual(bounds('all', '2026-09-21T00:00:00Z'), {});
  assert.deepEqual(bounds('today', '2026-09-20T22:30:00Z'), {
    fromUtc: '2026-09-20T22:00:00.000Z', toUtc: '2026-09-21T22:00:00.000Z',
  });
  assert.deepEqual(bounds('week', '2026-09-20T21:59:00Z'), {
    fromUtc: '2026-09-13T22:00:00.000Z', toUtc: '2026-09-20T22:00:00.000Z',
  });
  assert.deepEqual(bounds('week', '2026-09-20T22:00:00Z'), {
    fromUtc: '2026-09-20T22:00:00.000Z', toUtc: '2026-09-27T22:00:00.000Z',
  });
  assert.deepEqual(bounds('month', '2024-02-29T12:00:00Z'), {
    fromUtc: '2024-01-31T22:00:00.000Z', toUtc: '2024-02-29T22:00:00.000Z',
  });
  assert.deepEqual(bounds('month', '2026-12-31T21:59:00Z'), {
    fromUtc: '2026-11-30T22:00:00.000Z', toUtc: '2026-12-31T22:00:00.000Z',
  });
  assert.equal(bounds('custom', '2026-09-21', '2026-09-21').fromUtc, '2026-09-20T22:00:00.000Z');
  assert.equal(bounds('custom', '2026-09-21', '', '2026-09-21').toUtc, '2026-09-21T22:00:00.000Z');
  assert.ok(bounds('custom', '2026-09-21', '2026-02-30').error);
  assert.ok(bounds('custom', '2026-09-21', '2026-09-22', '2026-09-21').error);
  assert.ok(!bounds('custom', '2026-09-21', '2026-09-21', '2026-09-21').error);
  console.log('Admin period boundaries passed (Malawi midnight, Monday, leap year, open bounds, invalid dates).');
} finally {
  await server.close();
}
