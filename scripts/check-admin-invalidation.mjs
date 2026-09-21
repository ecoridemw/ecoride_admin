import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAdminInvalidationQueue } from '../src/utils/admin-invalidation-queue.ts';

test('coalesces repeated events while retaining distinct query prefixes', async () => {
  const invalidated = [];
  const queue = createAdminInvalidationQueue(key => invalidated.push(key), 1);
  for (let index = 0; index < 30; index++) queue.enqueue(['adminRidesActivity'], ['driver', 'a']);
  queue.enqueue(['riders']);
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.deepEqual(invalidated, [['adminRidesActivity'], ['driver', 'a'], ['riders']]);
  queue.dispose();
});

test('session disposal cancels queued work and refuses later events', async () => {
  const invalidated = [];
  const queue = createAdminInvalidationQueue(key => invalidated.push(key), 1);
  queue.enqueue(['adminWallets']);
  queue.dispose();
  queue.enqueue(['riders']);
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.deepEqual(invalidated, []);
});
