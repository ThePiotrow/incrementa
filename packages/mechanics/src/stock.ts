import { DomainError, quantity, ValidationError } from '@incrementa/core';
import type { DeepReadonly, OutputResult } from '@incrementa/core';
import { amountSchema } from './model.js';
import type { GameDefinition, GameState } from './model.js';

export interface StockLimit { readonly capacity: string; readonly overflow: 'clip' | 'reject' }

/** Single stock-credit rule across standard mechanics. Continuous/passive
 * overflow always clips rather than blocking time and all future commands. */
export function creditResource(
  state: Pick<GameState, 'resources'>,
  resource: DeepReadonly<GameDefinition['resources'][number]>,
  amount: string,
  options: { readonly outputLimit?: StockLimit; readonly cadence?: 'continuous' | 'discrete' } = {},
): OutputResult {
  const { id } = resource;
  if (!Object.hasOwn(state.resources, id)) throw new ValidationError('stock.resource', `missing balance ${id}`);
  const balance = quantity(state.resources[id]!);
  const requested = quantity(amountSchema.parse(amount));
  let accepted = requested;
  for (const policy of [resource.stock, options.outputLimit]) {
    if (!policy) continue;
    const capacity = quantity(amountSchema.parse(policy.capacity));
    if (balance.compare(capacity) > 0) throw new DomainError('CAPACITY_IN_USE', `Stored ${id} exceeds capacity`);
    const space = capacity.sub(balance);
    if (options.cadence !== 'continuous' && policy.overflow === 'reject' && requested.compare(space) > 0) throw new DomainError('OUTPUT_FULL', `Full ${id} storage`);
    if (accepted.compare(space) > 0) accepted = space;
  }
  state.resources[id] = balance.add(accepted).toString();
  return { accepted: accepted.toString(), discarded: requested.sub(accepted).toString() };
}
