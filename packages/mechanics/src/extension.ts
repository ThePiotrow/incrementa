import { copyData, freezeData, ValidationError } from '@incrementa/core';
import type { DeepReadonly, GameModule } from '@incrementa/core';
import { GameEngine } from '@incrementa/engine';
import type { GameDefinition, GameState, MechanicActions } from './model.js';
import { createInitialState, parseDefinition, parseGameState } from './validation.js';
import { standardModules } from './modules.js';

export type ExtendedDefinition<D> = GameDefinition & { extension: D };
export type ExtendedState<S> = GameState & { extension: S };

/** A typed application-owned namespace beside standard mechanics.
 * Each codec validates its own versions and references. Multiple extension modules
 * can share a composed codec without weakening the standard state validator.
 */
export interface MechanicsExtension<D, S> {
  parseDefinition(input: unknown, base: DeepReadonly<GameDefinition>): D;
  initialize(definition: DeepReadonly<ExtendedDefinition<D>>, base: DeepReadonly<GameState>): S;
  parseState(input: unknown, definition: DeepReadonly<ExtendedDefinition<D>>, base: DeepReadonly<GameState>): S;
  readonly modules: readonly GameModule<ExtendedState<S>, ExtendedDefinition<D>>[];
}

export interface ExtendedGameOptions<D, S> {
  readonly content: unknown;
  readonly extensionContent: unknown;
  readonly extension: MechanicsExtension<D, S>;
  /** Override standard modules deliberately, e.g. to coordinate production with expiry boundaries. */
  readonly standardModules?: readonly GameModule<GameState, GameDefinition>[];
}

/** Compose custom persistent facts with standard mechanics, using both validators.
 * The engine itself needs no knowledge of extension namespaces or schemas.
 */
export function createExtendedGame<D, S, A extends object = object>(options: ExtendedGameOptions<D, S>): GameEngine<ExtendedState<S>, ExtendedDefinition<D>, MechanicActions & A> {
  const base = parseDefinition(copyData(options.content));
  const extensionData = options.extension.parseDefinition(copyData(options.extensionContent), freezeData(copyData(base)));
  const definition = { ...base, extension: extensionData };
  const modules = options.standardModules ?? standardModules(base);
  for (const required of standardModules(base)) {
    if (![...modules, ...options.extension.modules].some(module => module.id === required.id)) {
      throw new ValidationError('modules', `content requires module: ${required.id}`);
    }
  }
  const lifted = modules.map(module => liftModule<S, D>(module));
  return new GameEngine({
    definition,
    modules: [...lifted, ...options.extension.modules],
    createState: (d, time) => {
      const state = createInitialState(d, time);
      return { ...state, extension: options.extension.initialize(d, freezeData(copyData(state))) };
    },
    parseState: (input, d) => {
      if (!input || typeof input !== 'object' || Array.isArray(input) || !('extension' in input)) {
        throw new ValidationError('state.extension', 'missing extension state');
      }
      const { extension, ...standard } = input;
      const state = parseGameState(standard, d);
      const extra = options.extension.parseState(extension, d, freezeData(copyData(state)));
      return { ...state, extension: extra };
    },
  });
}

function liftModule<S, D>(module: GameModule<GameState, GameDefinition>): GameModule<ExtendedState<S>, ExtendedDefinition<D>> {
  return {
    id: module.id,
    dependencies: module.dependencies ?? [],
    validate: definition => module.validate?.(definition),
    actions: (module.actions ?? []).map(action => ({
      id: action.id,
      availability: (context, input) => action.availability(context, input),
      execute: (context, input) => action.execute(context, input),
    })),
    systems: (module.systems ?? []).map(system => ({
      id: system.id,
      advance: (context, time) => system.advance(context, time),
    })),
  };
}
