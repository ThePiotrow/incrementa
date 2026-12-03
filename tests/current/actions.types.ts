import { actionFor } from '@incrementa/core';
import { createGameWithActions } from '@incrementa/mechanics';
import type { GameDefinition, GameState } from '@incrementa/mechanics';

const action = actionFor<GameState, GameDefinition>()({
  id: 'quest.complete',
  input: { parse(value: unknown): { amount: string } {
    if (typeof value !== 'object' || value === null || !('amount' in value) || typeof value.amount !== 'string') {
      throw new Error('Expected amount');
    }
    return { amount: value.amount };
  } },
  run(_context, { amount }) {
    return [{ type: 'quest.completed', data: { amount } }];
  },
});
const game = createGameWithActions({ id: 'typed', rulesVersion: '1' }, [action]);
const state = game.createState();
game.dispatch(state, 'quest.complete', { amount: '25' });
game.dispatchUnknown(state, 'external', 25);
// @ts-expect-error No declaration has this action ID.
game.dispatch(state, 'quest.complet', { amount: '25' });
// @ts-expect-error The schema returns a string amount, not a number.
game.dispatch(state, 'quest.complete', { amount: 25 });
// @ts-expect-error Missing required input field.
game.availability(state, 'quest.complete', {});

const transformAction = actionFor<GameState, GameDefinition>()({
  id: 'quest.transform',
  input: {
    // This structural marker corresponds to Zod's caller-side _input.
    _input: '' as string,
    parse(value: unknown): number {
      if (typeof value !== 'string') throw new Error('Expected string');
      return Number(value);
    },
  },
  run(_context, parsed) {
    const n: number = parsed;
    return [{ type: 'quest.transformed', data: { amount: String(n) } }];
  },
});
const transformed = createGameWithActions({ id: 'typed', rulesVersion: '1' }, [transformAction]);
transformed.dispatch(transformed.createState(), 'quest.transform', '25');
// @ts-expect-error The schema's caller input is a string even though the handler gets a number.
transformed.dispatch(transformed.createState(), 'quest.transform', 25);

const runtimeId: string = new Date().toISOString();
// @ts-expect-error A general string would silently open dispatch to arbitrary IDs.
actionFor<GameState, GameDefinition>()({ id: runtimeId, input: { parse: value => value }, run: () => [] });
