import { DomainError, ValidationError } from './errors.js';
import { copyData } from './json.js';
import type { DeepReadonly } from './json.js';
import type { ActionContext, InputSchema } from './contracts.js';

export type OutputCadence = 'continuous' | 'discrete';
export interface OutputResult { accepted: string; discarded: string }

/** Reusable game behavior. Instances are shared; player facts belong in context.state. */
export interface Outputable<S, D, Payload> {
  readonly schema: InputSchema<Payload>;
  readonly cadences?: readonly OutputCadence[];
  readonly amountKind?: 'fractional' | 'integer' | 'unique';
  validate?(payload: Payload, definition: DeepReadonly<D>): void;
  apply(context: ActionContext<S, D>, payload: Payload): OutputResult;
}

/** Optional class authoring API, with discrete emission as the default. */
export abstract class AbstractOutput<S, D, Payload> implements Outputable<S, D, Payload> {
  constructor(readonly schema: InputSchema<Payload>, readonly cadences: readonly OutputCadence[] = ['discrete']) {}
  validate(_payload: Payload, _definition: DeepReadonly<D>): void {}
  abstract apply(context: ActionContext<S, D>, payload: Payload): OutputResult;
}

export type Output<Catalog extends object> = {
  [K in keyof Catalog & string]: { type: K; payload: Catalog[K] }
}[keyof Catalog & string];
export type OutputEmitter<Catalog extends object> = {
  readonly [K in keyof Catalog & string]: (payload: Catalog[K]) => OutputResult
};
export type OutputFactory<Catalog extends object> = {
  readonly [K in keyof Catalog & string]: (payload: Catalog[K]) => { type: K; payload: Catalog[K] }
};
type Handlers<S, D, Catalog extends object> = { readonly [K in keyof Catalog]: Outputable<S, D, Catalog[K]> };

/** Typed calls for game authors; parse/emit also support data-driven adapters.
 * All mutations use the supplied transaction draft. Atomic rollback belongs to the engine.
 */
export class OutputRegistry<S, D, Catalog extends object> {
  private readonly handlers: Handlers<S, D, Catalog>;
  readonly create: OutputFactory<Catalog>;

  constructor(handlers: Handlers<S, D, Catalog>) {
    const registered = Object.create(null) as { [K in keyof Catalog]: Outputable<S, D, Catalog[K]> };
    const factories = Object.create(null) as { [K in keyof Catalog & string]: OutputFactory<Catalog>[K] };
    for (const key of Object.keys(handlers) as (keyof Catalog & string)[]) {
      if (!key || ['__proto__', 'constructor', 'prototype'].includes(key)) throw new ValidationError('outputs', 'invalid output name');
      const handler = handlers[key];
      const cadences = [...(handler.cadences ?? ['discrete'])];
      if (!cadences.length || cadences.some(c => c !== 'continuous' && c !== 'discrete')) throw new ValidationError('outputs', 'invalid cadence');
      // Snapshot registrations and bind methods so class handlers keep their receiver.
      registered[key] = Object.freeze({
        schema: Object.freeze({ parse: handler.schema.parse.bind(handler.schema) }),
        cadences: Object.freeze(cadences),
        validate: handler.validate?.bind(handler) ?? (() => {}),
        apply: handler.apply.bind(handler),
      });
      factories[key] = payload => ({ type: key, payload: this.parsePayload(key, payload) });
    }
    this.handlers = Object.freeze(registered);
    this.create = Object.freeze(factories);
  }

  private parsePayload<K extends keyof Catalog & string>(key: K, payload: unknown): Catalog[K] {
    return copyData(this.handlers[key].schema.parse(copyData(payload)));
  }

  /** Methods are inferred from registration: outputs.for(context).coins('10'). */
  for(context: ActionContext<S, D>, cadence: OutputCadence = 'discrete'): OutputEmitter<Catalog> {
    const emitters = Object.create(null) as { [K in keyof Catalog & string]: OutputEmitter<Catalog>[K] };
    for (const key of Object.keys(this.handlers) as (keyof Catalog & string)[]) {
      emitters[key] = payload => this.emit(context, { type: key, payload } as Output<Catalog>, cadence);
    }
    return Object.freeze(emitters);
  }

  parse(input: unknown): Output<Catalog> {
    const data = copyData(input);
    if (!data || typeof data !== 'object' || Array.isArray(data)
      || !('type' in data) || typeof data.type !== 'string' || !('payload' in data)
      || Object.keys(data).length !== 2 || !Object.hasOwn(this.handlers, data.type)) {
      throw new ValidationError('output', 'expected a registered output type and payload');
    }
    const key = data.type as keyof Catalog & string;
    // Own-key lookup and the selected schema establish this discriminator/payload relation.
    return { type: key, payload: this.parsePayload(key, data.payload) } as Output<Catalog>;
  }

  validate(input: unknown, definition: DeepReadonly<D>, cadence: OutputCadence = 'discrete'): Output<Catalog> {
    const output = this.parse(input);
    const handler = this.handlers[output.type];
    if (!handler.cadences!.includes(cadence)) throw new DomainError('OUTPUT_CADENCE', `${output.type} does not support ${cadence} emission`);
    handler.validate?.(output.payload, definition);
    return output;
  }

  emit(context: ActionContext<S, D>, output: Output<Catalog>, cadence: OutputCadence = 'discrete'): OutputResult {
    const parsed = this.validate(output, context.definition, cadence);
    return this.handlers[parsed.type].apply(context, parsed.payload);
  }

  emitMany(context: ActionContext<S, D>, outputs: readonly Output<Catalog>[], cadence: OutputCadence = 'discrete'): OutputResult[] {
    return outputs.map(output => this.emit(context, output, cadence));
  }
}

/** Set game types once; infer every output payload from its handler's schema. */
export function defineOutputs<S, D>() {
  return <Catalog extends object>(handlers: Handlers<S, D, Catalog>): OutputRegistry<S, D, Catalog> => new OutputRegistry(handlers);
}
