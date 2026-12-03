import { copyData, freezeData } from './json.js';
import { quantity } from './quantity.js';
import type { Quantity } from './quantity.js';
import { ValidationError } from './errors.js';

export interface NumericModifier {
  readonly operation: 'add' | 'multiply';
  readonly value: string;
}
export interface NumericContribution {
  readonly sourceId: string;
  readonly modifier: NumericModifier;
}
export interface StatContribution extends NumericContribution { readonly statId: string }
export interface StatDefinition {
  readonly id: string;
  readonly base: string;
  readonly minimum?: string;
  readonly maximum?: string;
}
export interface ModifierProvider<Context> {
  readonly id: string;
  /** Derive active contributions; source activation and targeting belong to the provider. */
  contributions(context: Context): readonly StatContribution[];
}
export interface ResolvedStat {
  readonly id: string;
  readonly base: string;
  readonly value: string;
  readonly contributions: readonly StatContribution[];
}

/** Shared nonnegative modifier arithmetic: additions first, then multiplications.
 * Preserves declaration order within each phase and never stores resolved values.
 */
export function resolveModifiers(base: string, contributions: readonly NumericContribution[]): Quantity {
  let result = quantity(base);
  for (const { modifier } of contributions) {
    if (!['add', 'multiply'].includes(modifier.operation) || quantity(modifier.value).compare('0') < 0) {
      throw new ValidationError('modifier', 'expected a nonnegative add/multiply operation');
    }
    if (modifier.operation === 'add') result = result.add(modifier.value);
  }
  for (const { modifier } of contributions) if (modifier.operation === 'multiply') result = result.mul(modifier.value);
  return result;
}

/** Explicit per-game stat registry. Names are open; no core list of game statistics.
 * Providers decide activation. Bounds clamp after stacking. No stat dependencies or recursion.
 */
export class StatResolver<Context> {
  private readonly definitions = new Map<string, StatDefinition>();
  private readonly providers: readonly ModifierProvider<Context>[];

  constructor(definitions: readonly StatDefinition[], providers: readonly ModifierProvider<Context>[] = []) {
    for (const definition of definitions) {
      if (!definition.id || this.definitions.has(definition.id)) throw new ValidationError('stats', `duplicate or empty ID ${definition.id}`);
      quantity(definition.base);
      if (definition.minimum !== undefined) quantity(definition.minimum);
      if (definition.maximum !== undefined) quantity(definition.maximum);
      if (definition.minimum !== undefined && definition.maximum !== undefined && quantity(definition.minimum).compare(definition.maximum) > 0) throw new ValidationError('stats.bounds', 'minimum exceeds maximum');
      this.definitions.set(definition.id, freezeData(copyData(definition)));
    }
    if (new Set(providers.map(p => p.id)).size !== providers.length || providers.some(p => !p.id)) throw new ValidationError('stats.providers', 'duplicate or empty provider ID');
    this.providers = [...providers];
  }

  resolve(id: string, context: Context): ResolvedStat {
    const definition = this.definitions.get(id);
    if (!definition) throw new ValidationError('stats', `unknown stat ${id}`);
    const all = this.providers.flatMap(provider => [...provider.contributions(context)]);
    for (const contribution of all) {
      if (!this.definitions.has(contribution.statId)) throw new ValidationError('modifier.statId', `unknown stat ${contribution.statId}`);
    }
    const contributions = all.filter(c => c.statId === id);
    let value = resolveModifiers(definition.base, contributions);
    if (definition.minimum !== undefined && value.compare(definition.minimum) < 0) value = quantity(definition.minimum);
    if (definition.maximum !== undefined && value.compare(definition.maximum) > 0) value = quantity(definition.maximum);
    return freezeData({ id, base: definition.base, value: value.toString(), contributions: copyData(contributions) });
  }
}
