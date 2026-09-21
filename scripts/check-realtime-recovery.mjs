import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HubConnectionState as State } from '@microsoft/signalr';
import { createAdminRealtimeRecovery } from '../src/utils/admin-realtime-recovery.ts';

const until = async (predicate) => {
  const deadline = Date.now() + 2_000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, 'Recovery did not reach the expected state');
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
};
function fixture({ failures = 0, joinFailures = 0, error = new Error('Network unavailable') } = {}) {
  let onclose;
  const states = [];
  const connection = {
    state: State.Disconnected, starts: 0, joins: 0, stops: 0,
    onclose(callback) { onclose = callback; },
    async start() {
      this.starts++;
      if (this.starts <= failures) throw error;
      this.state = State.Connected;
    },
    async invoke(method) {
      assert.equal(method, 'JoinAdminRoom');
      this.joins++;
      if (this.joins <= joinFailures) throw new Error('Room join interrupted');
    },
    async stop() { this.stops++; this.state = State.Disconnected; onclose?.(); },
  };
  return { connection, states, recovery: createAdminRealtimeRecovery(connection, (state) => states.push(state), [1]) };
}

test('catch-up runs after every successful room join, including reconnect', async () => {
  let closed;
  let caughtUp = 0;
  const connection = {
    state: State.Disconnected,
    onclose(callback) { closed = callback; },
    async start() { this.state = State.Connected; },
    async invoke() { assert.equal(this.state, State.Connected); },
    async stop() { this.state = State.Disconnected; closed?.(); },
  };
  const recovery = createAdminRealtimeRecovery(connection, () => {}, [1], () => caughtUp++);
  await recovery.recover();
  assert.equal(caughtUp, 1);
  await connection.stop();
  await until(() => caughtUp === 2);
  recovery.dispose();
});

test('initial failures recover and only report live after joining the room', async () => {
  const { connection, states, recovery } = fixture({ failures: 2 });
  await recovery.recover();
  await until(() => states.at(-1) === State.Connected);
  assert.equal(connection.starts, 3);
  assert.equal(connection.joins, 1);
  assert.equal(states[0], State.Connecting);
  recovery.dispose();
});

test('outages longer than five attempts continue recovering', async () => {
  const { connection, states, recovery } = fixture({ failures: 8 });
  await recovery.recover();
  await until(() => states.at(-1) === State.Connected);
  assert.equal(connection.starts, 9);
  recovery.dispose();
});

test('room membership failure reconnects before becoming live', async () => {
  const { connection, states, recovery } = fixture({ joinFailures: 1 });
  await recovery.recover();
  assert.ok(!states.includes(State.Connected));
  await until(() => states.at(-1) === State.Connected);
  assert.equal(connection.joins, 2);
  recovery.dispose();
});

test('socket closure recovers and rejoins', async () => {
  const { connection, recovery } = fixture();
  await recovery.recover();
  await connection.stop();
  await until(() => connection.joins === 2);
  recovery.dispose();
});

test('authentication rejection does not retry indefinitely', async () => {
  const { connection, states, recovery } = fixture({ failures: 5, error: Object.assign(new Error('Denied'), { statusCode: 403 }) });
  await recovery.recover();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(connection.starts, 1);
  assert.equal(states.at(-1), State.Disconnected);
  recovery.dispose();
});

test('disposal cancels retries and ignores later recovery requests', async () => {
  const { connection, recovery } = fixture({ failures: 50 });
  await recovery.recover();
  recovery.dispose();
  await recovery.recover();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(connection.starts, 1);
});

test('overlapping foreground and network triggers use one connection attempt', async () => {
  const { connection, recovery } = fixture();
  await Promise.all([recovery.recover(), recovery.recover(), recovery.recover()]);
  assert.equal(connection.starts, 1);
  recovery.dispose();
});
