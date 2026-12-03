import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineAction, defineOutputs } from '@incrementa/core';
import { createGame, explainProduction, resourceOutput } from '@incrementa/mechanics';

const base = { id: 'test-mechanics', rulesVersion: '1', resources: [{ id: 'coin', initialAmount: '0' }] };
const output = (type, id, amountPerSecondPerUnit) => ({ target: { type, id }, amountPerSecondPerUnit });
const producer = (id, initialOwned, outputs) => ({ id, initialOwned, production: { type: 'continuous', outputs } });
const cost = amount => ({ resourceId: 'coin', amount });

test('chained production gives the same quantities in one jump or split into ticks', () => {
  const a = producer('a', '1', [output('producer', 'b', '2')]);
  const b = producer('b', '0', [output('resource', 'coin', '3')]);
  const engine = createGame({ ...base, producers: [a, b] });
  const start = engine.createState();
  const one = engine.advanceTo(start, 2000).state;
  const split = engine.advanceTo(engine.advanceTo(start, 1000).state, 2000).state;

  assert.equal(one.resources.coin, '12');
  assert.equal(one.producers.b.generated, '4');
  assert.deepEqual(one.resources, split.resources);
  assert.deepEqual(one.producers, split.producers);
});

test('the game factory rejects a production cycle and unknown configuration fields', () => {
  const a = producer('a', '1', [output('producer', 'b', '2')]);
  const b = producer('b', '0', [output('producer', 'a', '1')]);

  assert.throws(() => createGame({ ...base, producers: [a, b] }), /cycle/i);
  assert.throws(() => createGame({ ...base, extra: true }), /extra/);
});

test('purchase, progression and equipment compose and explain production', () => {
  const target = { kind: 'producer', id: 'press', stat: 'outputMultiplier' };
  const engine = createGame({
    ...base,
    resources: [{ id: 'coin', initialAmount: '100' }],
    producers: [{
      ...producer('press', '1', [output('resource', 'coin', '2')]),
      purchase: { costs: [cost('8'), cost('2')], scaling: { type: 'geometric', factor: '2' } },
    }],
    upgrades: [{ id: 'output', modifiers: [{ target, operation: 'add', value: '1' }] }],
    slotGroups: [{ id: 'gear', baseCapacity: 0, maxCapacity: 1, acceptTags: ['badge'] }],
    collectibles: [{ id: 'badge', tags: ['badge'], modifiers: [{ target, operation: 'multiply', value: '3' }] }],
    initialItems: [{ id: 'badge1', definitionId: 'badge' }],
    nodes: [{ id: 'research', costs: [cost('5')], rewards: [
      { type: 'upgrade', upgradeId: 'output' }, { type: 'slots', groupId: 'gear', count: 1 },
    ] }],
  });
  const equip = { groupId: 'gear', slot: 0, instanceId: 'badge1' };
  const initial = engine.createState();
  assert.equal(engine.availability(initial, 'equipment.equip', equip).code, 'SLOT_LOCKED');

  const bought = engine.dispatch(initial, 'producer.buy', { producerId: 'press', quantity: 2 }).state;
  assert.equal(bought.resources.coin, '70'); // (8+2) × (2⁰+2¹), excluding initial ownership.
  const researched = engine.dispatch(bought, 'progression.acquire', { nodeId: 'research' }).state;
  const equipped = engine.dispatch(researched, 'equipment.equip', equip).state;
  assert.equal(explainProduction(engine.definition, equipped, 'press').value, '6');
  assert.equal(engine.advanceTo(equipped, 1000).state.resources.coin, '101'); // 65 + 3 × 2 × 6
});

test('a resource output reports overflow and does not mutate the input snapshot', () => {
  const outputs = defineOutputs()({ coin: resourceOutput({ resourceId: 'coin', capacity: '100', overflow: 'clip' }) });
  const award = defineAction({
    id: 'award',
    input: { parse: value => value },
    run(ctx) {
      return [{ type: 'awarded', data: outputs.for(ctx).coin('10') }];
    },
  });
  const engine = createGame({
    ...base, resources: [{ id: 'coin', initialAmount: '95' }],
  }, {
    extensions: [{ id: 'awards', actions: [award] }],
  });

  const initial = engine.createState();
  const grant = engine.dispatch(initial, 'award', {});
  assert.deepEqual(grant.events[0].data, { accepted: '5', discarded: '5' });
  assert.equal(initial.resources.coin, '95');
  assert.equal(grant.state.resources.coin, '100');
});
