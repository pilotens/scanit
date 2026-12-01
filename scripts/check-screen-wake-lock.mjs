// Run the actual TypeScript controller with Node 22.13+ --experimental-strip-types.
// These simulate browser lifecycle events; they do not claim device validation.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScreenWakeLock } from '../src/services/sensors/screenWakeLock.ts';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}

class FakeHandle {
  released = false;
  releaseCalls = 0;
  listeners = new Set();
  addEventListener(type, listener) { assert.equal(type, 'release'); this.listeners.add(listener); }
  removeEventListener(type, listener) { assert.equal(type, 'release'); this.listeners.delete(listener); }
  systemRelease() {
    if (this.released) return;
    this.released = true;
    for (const listener of [...this.listeners]) listener();
  }
  async release() { this.releaseCalls += 1; this.systemRelease(); }
}

function harness({visible = true, supported = true} = {}) {
  const state = {visible, requests: [], statuses: []};
  const controller = createScreenWakeLock({
    request: supported ? () => {
      const call = deferred();
      state.requests.push(call);
      return call.promise;
    } : null,
    isVisible: () => state.visible,
    onStatus: value => state.statuses.push(value),
  });
  return {controller, state, latest: () => state.statuses.at(-1)};
}

test('one synchronous request serves overlapping starts/refreshes and stop releases it once', async () => {
  const {controller, state, latest} = harness();
  const starting = controller.start();
  assert.equal(state.requests.length, 1);
  assert.equal(latest(), 'requesting');
  assert.equal(controller.refresh(), starting);
  assert.equal(controller.start(), starting);
  const handle = new FakeHandle();
  state.requests[0].resolve(handle);
  await starting;
  assert.equal(latest(), 'active');
  await controller.refresh();
  assert.equal(state.requests.length, 1);
  controller.stop();
  controller.stop();
  assert.equal(handle.releaseCalls, 1);
  assert.equal(handle.listeners.size, 0);
  assert.equal(latest(), 'inactive');
  assert.equal(state.requests.length, 1);
});

test('unsupported and rejected requests never report active, and explicit refresh can retry', async () => {
  const unsupported = harness({supported: false});
  await unsupported.controller.start();
  assert.equal(unsupported.latest(), 'unsupported');
  assert.equal(unsupported.state.requests.length, 0);
  unsupported.controller.stop();
  assert.equal(unsupported.latest(), 'inactive');

  const {controller, state, latest} = harness();
  const rejected = controller.start();
  state.requests[0].reject(new Error('Browser policy denied the request'));
  await rejected;
  assert.equal(latest(), 'unavailable');
  const retry = controller.refresh();
  state.requests[1].resolve(new FakeHandle());
  await retry;
  assert.equal(latest(), 'active');
  controller.stop();
});

test('synchronous request failures are contained and reported honestly', async () => {
  const statuses = [];
  const controller = createScreenWakeLock({
    request: () => { throw new Error('Unavailable'); },
    isVisible: () => true,
    onStatus: value => statuses.push(value),
  });
  await controller.start();
  assert.deepEqual(statuses, ['requesting', 'unavailable']);
  controller.stop();
});

test('hidden pages do not request; returning while desired restores protection', async () => {
  const {controller, state, latest} = harness({visible: false});
  await controller.start();
  assert.equal(latest(), 'hidden');
  assert.equal(state.requests.length, 0);
  state.visible = true;
  const visible = controller.refresh();
  const first = new FakeHandle();
  state.requests[0].resolve(first);
  await visible;
  assert.equal(latest(), 'active');
  state.visible = false;
  await controller.refresh();
  assert.equal(first.releaseCalls, 1);
  assert.equal(latest(), 'hidden');
  assert.equal(state.requests.length, 1);
  state.visible = true;
  const returned = controller.refresh();
  state.requests[1].resolve(new FakeHandle());
  await returned;
  assert.equal(latest(), 'active');
  controller.stop();
  await controller.refresh();
  assert.equal(state.requests.length, 2);
  assert.equal(latest(), 'inactive');
});

test('a pending acquisition resolved while hidden is released instead of adopted', async () => {
  const {controller, state, latest} = harness();
  const pending = controller.start();
  state.visible = false;
  await controller.refresh();
  const late = new FakeHandle();
  state.requests[0].resolve(late);
  await pending;
  assert.equal(late.releaseCalls, 1);
  assert.equal(late.listeners.size, 0);
  assert.equal(latest(), 'hidden');
  assert.ok(!state.statuses.includes('active'));
  state.visible = true;
  const returned = controller.refresh();
  state.requests[1].resolve(new FakeHandle());
  await returned;
  assert.equal(latest(), 'active');
  controller.stop();
});

test('visible system release gets at most one automatic recovery per session', async () => {
  const {controller, state, latest} = harness();
  const first = new FakeHandle();
  const started = controller.start();
  state.requests[0].resolve(first);
  await started;
  first.systemRelease();
  assert.equal(state.requests.length, 2);
  assert.equal(latest(), 'requesting');
  const recovering = controller.refresh();
  const second = new FakeHandle();
  state.requests[1].resolve(second);
  await recovering;
  assert.equal(latest(), 'active');
  second.systemRelease();
  await Promise.resolve();
  assert.equal(latest(), 'unavailable');
  assert.equal(state.requests.length, 2);

  const manual = controller.refresh();
  const third = new FakeHandle();
  state.requests[2].resolve(third);
  await manual;
  third.systemRelease();
  assert.equal(state.requests.length, 3);
  assert.equal(latest(), 'unavailable');

  controller.stop();
  const restarted = controller.start();
  const fourth = new FakeHandle();
  state.requests[3].resolve(fourth);
  await restarted;
  fourth.systemRelease();
  assert.equal(state.requests.length, 5);
  const recovery = controller.refresh();
  state.requests[4].resolve(new FakeHandle());
  await recovery;
  controller.stop();
});

test('system release while hidden waits for visibility without using the visible recovery budget', async () => {
  const {controller, state, latest} = harness();
  const started = controller.start();
  const first = new FakeHandle();
  state.requests[0].resolve(first);
  await started;
  state.visible = false;
  first.systemRelease();
  assert.equal(latest(), 'hidden');
  assert.equal(state.requests.length, 1);
  state.visible = true;
  const returned = controller.refresh();
  const second = new FakeHandle();
  state.requests[1].resolve(second);
  await returned;
  second.systemRelease();
  assert.equal(state.requests.length, 3);
  const recovered = controller.refresh();
  state.requests[2].resolve(new FakeHandle());
  await recovered;
  controller.stop();
});

test('stop disposes a late pending handle and cannot be undone by its resolution', async () => {
  const {controller, state, latest} = harness();
  const started = controller.start();
  controller.stop();
  const late = new FakeHandle();
  state.requests[0].resolve(late);
  await started;
  assert.equal(late.releaseCalls, 1);
  assert.equal(latest(), 'inactive');
  assert.deepEqual(state.statuses, ['requesting', 'inactive']);
  assert.equal(state.requests.length, 1);
});

test('an old generation resolving after a new active session cannot replace or release its lock', async () => {
  const {controller, state, latest} = harness();
  const oldStart = controller.start();
  controller.stop();
  const newStart = controller.start();
  const newer = new FakeHandle();
  state.requests[1].resolve(newer);
  await newStart;
  const statuses = [...state.statuses];
  const older = new FakeHandle();
  state.requests[0].resolve(older);
  await oldStart;
  assert.equal(older.releaseCalls, 1);
  assert.equal(newer.releaseCalls, 0);
  assert.equal(latest(), 'active');
  assert.deepEqual(state.statuses, statuses);
  controller.stop();
  assert.equal(newer.releaseCalls, 1);
});

test('a stale rejected request cannot overwrite a newer active session', async () => {
  const {controller, state, latest} = harness();
  const oldStart = controller.start();
  controller.stop();
  const newStart = controller.start();
  state.requests[1].resolve(new FakeHandle());
  await newStart;
  state.requests[0].reject(new Error('Old request denied'));
  await oldStart;
  assert.equal(latest(), 'active');
  controller.stop();
});

test('dispose releases held and late locks and suppresses all later callbacks/acquisition', async () => {
  const heldCase = harness();
  const started = heldCase.controller.start();
  const held = new FakeHandle();
  heldCase.state.requests[0].resolve(held);
  await started;
  const before = [...heldCase.state.statuses];
  heldCase.controller.dispose();
  heldCase.controller.dispose();
  heldCase.controller.stop();
  await heldCase.controller.start();
  await heldCase.controller.refresh();
  assert.equal(held.releaseCalls, 1);
  assert.equal(held.listeners.size, 0);
  assert.equal(heldCase.state.requests.length, 1);
  assert.deepEqual(heldCase.state.statuses, before);

  const lateCase = harness();
  const pending = lateCase.controller.start();
  lateCase.controller.dispose();
  const late = new FakeHandle();
  lateCase.state.requests[0].resolve(late);
  await pending;
  assert.equal(late.releaseCalls, 1);
  assert.deepEqual(lateCase.state.statuses, ['requesting']);
});

test('an already released returned handle never reports active or triggers a recovery loop', async () => {
  const {controller, state, latest} = harness();
  const started = controller.start();
  const handle = new FakeHandle();
  handle.systemRelease();
  state.requests[0].resolve(handle);
  await started;
  assert.equal(latest(), 'unavailable');
  assert.equal(state.requests.length, 1);
  assert.equal(handle.listeners.size, 0);
  assert.ok(!state.statuses.includes('active'));
  controller.stop();
});
