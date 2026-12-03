import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { actionFor, allowed, denied } from '@incrementa/core';
import { GameEngine } from '@incrementa/engine';
import { createGameWithActions } from '@incrementa/mechanics';

function rawEngine(action) {
  return new GameEngine({
    definition: { id: 'raw', rulesVersion: '1' },
    createState: (definition, time) => ({
      gameId: definition.id, rulesVersion: definition.rulesVersion, schemaVersion: 1,
      revision: 0, time, quantity: 0,
    }),
    parseState: state => state,
    modules: [{
      id: 'raw',
      actions: [action],
      systems: [{ id: 'tick', advance({ state }, time) { state.quantity += time - state.time; return []; } }],
    }],
  });
}

test('the engine blocks an unavailable raw action before its execute, including on an advanced draft', () => {
  let ran = 0;
  let checked = 0;
  const game = rawEngine({
    id: 'raw.buy',
    availability({ state }, input) {
      checked++;
      assert.equal(Object.isFrozen(state), true);
      assert.equal(Object.isFrozen(input), true);
      assert.equal(state.time, 3);
      assert.equal(state.quantity, 3);
      return denyBeforeStock(state, input);
    },
    execute({ state }) {
      ran++;
      state.quantity -= 4;
      return [];
    },
  });
  const state = game.createState();
  assert.throws(() => game.dispatchUnknown(state, 'raw.buy', { quantity: 4 }, 3), {
    code: 'OUT_OF_STOCK', message: 'Not enough stock',
  });
  assert.equal(checked, 1);
  assert.equal(ran, 0);
  assert.deepEqual({ time: state.time, quantity: state.quantity, revision: state.revision }, { time: 0, quantity: 0, revision: 0 });
});

function denyBeforeStock(state, input) {
  return state.quantity >= input.quantity ? allowed : denied('OUT_OF_STOCK', 'Not enough stock');
}

test('an allowed raw action checks the advanced state and executes once', () => {
  let ran = 0;
  const game = rawEngine({
    id: 'raw.buy',
    availability: ({ state }, input) => denyBeforeStock(state, input),
    execute({ state }, input) {
      ran++;
      state.quantity -= input.quantity;
      return [{ type: 'buy', data: {} }];
    },
  });
  const result = game.dispatchUnknown(game.createState(), 'raw.buy', { quantity: 4 }, 5);
  assert.equal(ran, 1);
  assert.equal(result.state.quantity, 1);
  assert.equal(result.state.time, 5);
  assert.deepEqual(result.events.map(event => event.type), ['buy']);
});

test('the schema registered with a typed game remains authoritative to external callers', () => {
  const grant = actionFor()({
    id: 'quest.complete',
    input: { parse(input) { if (typeof input !== 'string') throw Error('Expected string'); return input; } },
    run(_context, amount) { return [{ type: 'granted', data: { amount } }]; },
  });
  const game = createGameWithActions({ id: 'quest', rulesVersion: '1' }, [grant]);
  assert.throws(() => game.dispatchUnknown(game.createState(), 'quest.complete', 7), { code: 'INVALID_INPUT' });
  assert.deepEqual(game.dispatch(game.createState(), 'quest.complete', '7').events, [{ type: 'granted', data: { amount: '7' } }]);
});

test('public TypeScript consumer keeps declared IDs and rejects input mismatches', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  execFileSync(process.execPath, [
    'node_modules/typescript/bin/tsc', '--ignoreConfig', '--noEmit', '--strict',
    '--module', 'NodeNext', '--target', 'ES2022', 'tests/current/actions.types.ts',
  ], { cwd: root, encoding: 'utf8' });
});
