import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceTimeline, createTimeline, defineAction, denied, DomainError, nextRandom, quantity, schedule, seedRandom } from '@incrementa/core';
import { deserializeState, serializeState } from '@incrementa/runtime-local';
import { makeEngine } from './fixture.mjs';

test('production before an action uses the old multiplier, including across a save', () => {
  const engine = makeEngine();
  const initial = engine.createState();
  const boosted = engine.dispatch(initial, 'boost', {}, 100).state;
  const continued = engine.advanceTo(boosted, 200).state;
  const reloaded = deserializeState(engine, serializeState(engine, boosted));

  assert.equal(initial.stock, 0);
  assert.equal(boosted.stock, 100);
  assert.equal(continued.stock, 300);
  assert.deepEqual(engine.advanceTo(reloaded, 200).state, continued);
});

test('a failed action leaves time, production and RNG unchanged', () => {
  const fail = defineAction({
    id: 'fail',
    input: { parse: value => value },
    run({ state }) {
      nextRandom(state.random);
      throw new DomainError('TEST_FAILURE', 'Abort the transition');
    },
  });
  const engine = makeEngine({ actions: [fail] });
  const initial = engine.createState();
  const before = structuredClone(initial);

  assert.throws(() => engine.dispatch(initial, 'fail', {}, 5), { code: 'TEST_FAILURE' });
  assert.deepEqual(initial, before);
  assert.equal(engine.advanceTo(initial, 5).state.stock, 5);
});

test('a denied defineAction cannot execute', () => {
  const blocked = defineAction({
    id: 'blocked',
    input: { parse: value => value },
    check: () => denied('BLOCKED', 'Not available'),
    run: () => assert.fail('denied action ran'),
  });
  const engine = makeEngine({ actions: [blocked] });
  const initial = engine.createState();

  assert.equal(engine.availability(initial, 'blocked', {}).allowed, false);
  assert.throws(() => engine.dispatch(initial, 'blocked', {}), { code: 'BLOCKED' });
});

test('timeline deadlines, tie order and seeded RNG are stable across partitioning', () => {
  function replay(parts) {
    const timeline = createTimeline();
    const rng = seedRandom('timeline');
    const events = [];
    schedule(timeline, 8, 'C');
    schedule(timeline, 2, 'A');
    schedule(timeline, 2, 'B');
    for (const elapsed of parts) {
      advanceTimeline(timeline, elapsed, event => events.push([event.value, nextRandom(rng)]));
    }
    return { events, rng };
  }

  const single = replay([10]);
  assert.deepEqual(single.events.map(([value]) => value), ['A', 'B', 'C']);
  assert.deepEqual(replay([1, 1, 3, 5]), single);
});

test('quantities retain fractional precision and serialize huge values without overflow', () => {
  assert.equal(quantity('0.1').add('0.2').toString(), '0.3');
  const huge = quantity('1e10000').mul('3').toString();
  assert.equal(typeof huge, 'string');
  assert.equal(quantity(huge).compare('3e10000'), 0);
});

test('a paused logical timeline stops at the decision and does not bank elapsed time', () => {
  const timeline = createTimeline();
  const events = [];
  schedule(timeline, 2, 'decision');
  schedule(timeline, 5, 'after');
  const handle = ({ value }) => {
    events.push(value);
    if (value === 'decision') timeline.paused = true;
  };

  advanceTimeline(timeline, 10, handle);
  advanceTimeline(timeline, 30, handle);
  assert.equal(timeline.time, 2);
  assert.deepEqual(events, ['decision']);

  timeline.paused = false;
  advanceTimeline(timeline, 3, handle);
  assert.equal(timeline.time, 5);
  assert.deepEqual(events, ['decision', 'after']);
});
