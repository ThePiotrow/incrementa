import { defineAction, seedRandom } from '@incrementa/core';
import { GameEngine } from '@incrementa/engine';

const definition = { id: 'test-engine', rulesVersion: '1' };

export const production = {
  id: 'production',
  advance({ state }, to) {
    state.stock += (to - state.time) * state.multiplier;
    return [];
  },
};

export const boost = defineAction({
  id: 'boost',
  input: { parse: value => value },
  run({ state }) {
    state.multiplier = 2;
    return [];
  },
});

export function makeEngine({ systems = [production], actions = [boost], extraState = () => ({}) } = {}) {
  return new GameEngine({
    definition,
    modules: [{ id: 'fixture', systems, actions }],
    createState: (_, time) => ({
      gameId: definition.id, rulesVersion: definition.rulesVersion,
      schemaVersion: 1, revision: 0, time, stock: 0, multiplier: 1,
      random: seedRandom('incrementa-tests'), ...extraState(),
    }),
    parseState: state => state,
  });
}
