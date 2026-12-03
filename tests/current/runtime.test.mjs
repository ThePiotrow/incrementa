import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceTimeline, createTimeline, schedule } from '@incrementa/core';
import { LocalRuntime, LocalSession, MemoryGameRepository } from '@incrementa/runtime-local';
import { makeEngine } from './fixture.mjs';

test('a rejected write does not publish an action, and the next dispatch can save', async () => {
  const storage = new MemoryGameRepository();
  let reject = false;
  const repository = {
    load: key => storage.load(key),
    save: async (key, value) => {
      if (reject) throw new Error('test quota');
      await storage.save(key, value);
    },
  };
  let now = 0;
  const open = () => LocalSession.open({
    engine: makeEngine(), repository, key: 'runtime', clock: { now: () => now }, autoStart: false,
  });
  const session = await open();
  const values = [];
  session.watch(state => state.multiplier, value => values.push(value));
  const before = session.snapshot;
  const savedBefore = await storage.load('runtime');

  reject = true;
  now = 3;
  await assert.rejects(session.dispatch('boost', {}), /test quota/);
  assert.deepEqual(session.snapshot, before);
  assert.equal(await storage.load('runtime'), savedBefore);
  assert.deepEqual(values, [1]);

  reject = false;
  await session.dispatch('boost', {});
  assert.equal(session.snapshot.stock, 3);
  assert.deepEqual(values, [1, 2]);
  await session.close();

  const reopened = await open();
  assert.equal(reopened.snapshot.multiplier, 2);
  assert.equal(reopened.snapshot.stock, 3);
  await reopened.close();
});

test('sessions sharing a repository keep separate state and saves', async () => {
  const engine = makeEngine();
  const repository = new MemoryGameRepository();
  const open = key => LocalSession.open({
    engine, repository, key, clock: { now: () => 0 }, autoStart: false,
  });
  const left = await open('left');
  const right = await open('right');

  await left.dispatch('boost', {});
  assert.equal(right.snapshot.multiplier, 1);
  assert.notEqual(await repository.load('left'), await repository.load('right'));
  await Promise.all([left.close(), right.close()]);
});

for (const [mode, Runtime] of [['runtime', LocalRuntime], ['session', LocalSession]]) {
  test(`${mode}: clock rollback preserves the saved high-water mark with no double credit`, async () => {
    let now = 0;
    const engine = makeEngine();
    const repository = new MemoryGameRepository();
    const open = () => Runtime.open({ engine, repository, key: 'rollback',
      clock: { now: () => now }, autoStart: false });
    const advance = instance => Runtime === LocalRuntime ? instance.advance() : instance.save();
    const first = await open();
    now = 1000;
    await advance(first);
    now = 500;
    const resumed = await open();
    assert.equal(resumed.snapshot.time, 1000);
    assert.equal(resumed.snapshot.stock, 1000);
    await resumed.dispatch('boost', {});
    assert.equal(resumed.snapshot.stock, 1000);
    now = 1100;
    await advance(resumed);
    assert.equal(resumed.snapshot.stock, 1200);
    now = -1;
    await assert.rejects(advance(resumed), /expected nonnegative safe integer/);
    now = 1100;
    assert.equal((await open()).snapshot.stock, 1200);
    assert.throws(() => engine.advanceTo(resumed.snapshot, 1000), { code: 'TIME_REVERSED' });
  });

  test(`${mode}: reopen drains over 10,000 old tasks (including equal deadlines) exactly once`, async () => {
    let now = 0;
    const size = 10_251;
    let calls = 0;
    const engine = makeEngine({
      extraState() {
        const timeline = createTimeline();
        timeline.queue = Array.from({ length: size }, (_, sequence) => ({
          at: sequence < 10_001 ? 1 : sequence - 9_999, sequence, value: sequence,
        }));
        timeline.nextSequence = size;
        return { timeline, processed: [] };
      },
      systems: [{
        id: 'deadlines',
        advance({ state }, to) {
          advanceTimeline(state.timeline, to - state.time, event => {
            calls++;
            state.processed.push(event.value);
          }, 2, 2);
          return [];
        },
      }],
    });
    const repository = new MemoryGameRepository();
    const open = () => Runtime.open({ engine, repository, key: 'absence',
      clock: { now: () => now }, autoStart: false });
    await open();
    now = 500;
    const resumed = await open();
    assert.equal(resumed.snapshot.time, 500);
    assert.deepEqual(resumed.snapshot.processed, Array.from({ length: size }, (_, i) => i));
    assert.deepEqual(resumed.snapshot.timeline.queue, []);
    assert.deepEqual((await open()).snapshot.processed, resumed.snapshot.processed);
    assert.equal(calls, size);
  });
}

test('timeline bounds recursively generated work both at one timestamp and across timestamps, atomically', () => {
  for (const [offset, expected] of [[0, /same-time event budget/], [1, /generated-event budget/]]) {
    const engine = makeEngine({
      extraState() {
        const timeline = createTimeline();
        schedule(timeline, 1, 'root');
        return { timeline, processed: [] };
      },
      systems: [{
        id: 'recursive',
        advance({ state }, to) {
          advanceTimeline(state.timeline, to - state.time, event => {
            state.processed.push(event.value);
            schedule(state.timeline, event.at + offset, 'child');
          }, 2, 4);
          return [];
        },
      }],
    });
    const original = engine.createState();
    assert.throws(() => engine.advanceTo(original, 50), expected);
    assert.deepEqual(original.processed, []);
    assert.equal(original.timeline.queue[0].value, 'root');
    assert.equal(original.time, 0);
  }
});

test('same deadline preserves insertion order across old and newly scheduled work', () => {
  const timeline = createTimeline();
  const values = [];
  schedule(timeline, 1, 'root');
  schedule(timeline, 2, 'old');
  assert.equal(advanceTimeline(timeline, 2, ({ at, value }) => {
    values.push(value);
    if (value === 'root') schedule(timeline, 2, 'waiting before time 2');
    if (value === 'old') schedule(timeline, at, 'recursive');
  }, 1, 2), 4);
  assert.deepEqual(values, ['root', 'old', 'waiting before time 2', 'recursive']);
});

test('post-commit observers see catch-up and timer events; rejected writes and no-ops emit nothing', async () => {
  const storage = new MemoryGameRepository();
  let reject = false;
  const repository = {
    load: key => storage.load(key),
    save: async (key, value) => {
      if (reject) throw new Error('test quota');
      await storage.save(key, value);
    },
  };
  let now = 0;
  let timer;
  const errors = [];
  const observed = [];
  const engine = makeEngine({
    systems: [{ id: 'events', advance({ state }, to) {
      state.stock += to - state.time;
      return [{ type: 'watered', data: { time: String(to) } }];
    } }],
  });
  const open = onTransition => LocalSession.open({
    engine, repository, key: 'events', clock: { now: () => now }, autoStart: false,
    onTransition, onError: error => errors.push(error.message),
    scheduler: { schedule(callback, delay) {
      if (delay === 50) timer = callback;
      return () => {};
    } },
  });
  await (await open()).close();
  now = 2;
  const session = await open(transition => observed.push(transition));
  assert.equal((await storage.load('events')).includes('"time":2'), true);
  assert.deepEqual(observed.map(t => t.events[0]?.type), ['watered']);
  const stopThrower = session.subscribeTransitions(() => { throw Error('observer boom'); });
  const stopAsyncThrower = session.subscribeTransitions(async () => { throw Error('async observer boom'); });
  const later = [];
  const unsubscribe = session.subscribeTransitions(t => {
    assert.equal(t.state.time, session.snapshot.time);
    later.push(t);
  });
  reject = true;
  now = 3;
  await assert.rejects(session.dispatch('boost', {}), /test quota/);
  assert.equal(later.length, 0);
  assert.equal(session.snapshot.time, 2);
  reject = false;
  await session.dispatch('boost', {});
  assert.equal(session.snapshot.multiplier, 2);
  assert.equal(Object.isFrozen(later[0].state), true);
  assert.equal(Object.isFrozen(later[0].events[0].data), true);
  assert.equal(errors[0], 'observer boom');
  await new Promise(setImmediate);
  assert.deepEqual(errors, ['observer boom', 'async observer boom']);
  stopThrower();
  stopAsyncThrower();
  await session.save();
  assert.equal(later.length, 1);
  session.start();
  await new Promise(setImmediate);
  now = 4;
  timer();
  await new Promise(setImmediate);
  assert.deepEqual(later.map(t => t.events[0].data.time), ['3', '4']);
  unsubscribe();
  await session.close();
  assert.equal(later.length, 2);
});
