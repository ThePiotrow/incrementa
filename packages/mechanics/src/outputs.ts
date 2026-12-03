import { DomainError, quantity, ValidationError } from '@incrementa/core';
import type { DeepReadonly, Outputable, ReadContext } from '@incrementa/core';
import { amountSchema, idSchema } from './model.js';
import type { GameDefinition, GameState } from './model.js';

export interface ResourceOutputOptions<S, D> {
  readonly resourceId: string;
  readonly capacity?: string | ((context: ReadContext<S, D>) => string);
  readonly overflow?: 'clip' | 'reject';
}

/** Ready-to-use decimal resource reward, with an optional constant or derived capacity. */
export function resourceOutput<S extends GameState = GameState, D extends GameDefinition = GameDefinition>(
  options: ResourceOutputOptions<S, D>,
): Outputable<S, D, string> {
  const resourceId = idSchema.parse(options.resourceId);
  const { capacity, overflow = 'reject' } = options;
  if (overflow !== 'clip' && overflow !== 'reject') throw new ValidationError('output.overflow', 'expected clip or reject');
  if (typeof capacity === 'string') amountSchema.parse(capacity);
  return {
    amountKind: 'fractional', cadences: ['continuous', 'discrete'],
    schema: { parse: input => quantity(amountSchema.parse(input)).toString() },
    validate: (_amount, definition) => {
      if (!definition.resources.some(r => r.id === resourceId)) throw new ValidationError('output.resource', `unknown resource ${resourceId}`);
    },
    apply: (context, amount) => {
      const { state } = context;
      if (!Object.hasOwn(state.resources, resourceId)) throw new ValidationError('output.resource', `missing balance ${resourceId}`);
      const balance = quantity(state.resources[resourceId]!);
      let accepted = quantity(amount);
      if (capacity !== undefined) {
        const limit = quantity(amountSchema.parse(typeof capacity === 'function' ? capacity({ state: state as DeepReadonly<S>, definition: context.definition }) : capacity));
        if (balance.compare(limit) > 0) throw new DomainError('CAPACITY_IN_USE', `Stored ${resourceId} exceeds capacity`);
        const space = limit.sub(balance);
        if (accepted.compare(space) > 0) {
          if (overflow === 'reject') throw new DomainError('OUTPUT_FULL', `Full ${resourceId} storage`);
          accepted = space;
        }
      }
      state.resources[resourceId] = balance.add(accepted).toString();
      return { accepted: accepted.toString(), discarded: quantity(amount).sub(accepted).toString() };
    },
  };
}
