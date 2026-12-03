import { ValidationError } from '@incrementa/core';
import type { ActionCatalog, GameModule, TypedRegisteredAction } from '@incrementa/core';
import { GameEngine } from '@incrementa/engine';
import type { GameDefinition, GameState, MechanicActions } from './model.js';
import { createInitialState, parseDefinition, parseGameState } from './validation.js';
import { standardModules } from './modules.js';

export interface GameOptions {
  /** If omitted, include only modules used by the definition. */
  readonly modules?: readonly GameModule<GameState, GameDefinition>[];
  readonly extensions?: readonly GameModule<GameState, GameDefinition>[];
}

/** Assemble validated JSON or typed content. Custom action catalogs extend typed dispatch. */
export function createGame<CustomActions extends object = object>(content: unknown, options: GameOptions = {}): GameEngine<GameState, GameDefinition, MechanicActions & CustomActions> {
  const definition = parseDefinition(content);
  const required = standardModules(definition);
  const modules = [...(options.modules ?? required), ...(options.extensions ?? [])];
  for (const module of required) if (!modules.some(m => m.id === module.id)) throw new ValidationError('modules', `content requires module: ${module.id}`);
  return new GameEngine({ definition, modules, createState: createInitialState, parseState: parseGameState });
}

/** Register custom actions from the same tuple that supplies the typed dispatch catalog. */
export function createGameWithActions<const Actions extends readonly TypedRegisteredAction<GameState, GameDefinition, string, unknown>[]>(
  content: unknown, actions: Actions, options: GameOptions = {},
): GameEngine<GameState, GameDefinition, MechanicActions & ActionCatalog<Actions>> {
  return createGame<ActionCatalog<Actions>>(content, {
    ...options,
    extensions: [...(options.extensions ?? []), { id: 'author.actions', actions }],
  });
}

export { gameDefinitionSchema, gameStateSchema, idSchema, amountSchema, modifierSchema, selectorSchema, buyProducerSchema, acquireNodeSchema, equipSchema, unequipSchema } from './model.js';
export type { GameContent, GameDefinition, GameState, ProducerDefinition, Modifier, Selector, Cost, EntityInstance, MechanicActions } from './model.js';
export { parseDefinition, parseGameState, createInitialState, slotCapacity, topologicalOrder } from './validation.js';
export { economyModule, canAfford, payCosts, purchaseCosts, sumCosts } from './economy.js';
export { modifiersModule, productionModule, continuousProduction, integrateProduction } from './production.js';
export { progressionModule } from './progression.js';
export { equipmentModule } from './equipment.js';
export { activeModifiers, explainProduction, matchesTarget, modifierTargets, resolveStat } from './stats.js';
export type { ModifierContribution, StatExplanation } from './stats.js';
export { standardModules } from './modules.js';
export { createExtendedGame } from './extension.js';
export type { ExtendedDefinition, ExtendedState, MechanicsExtension, ExtendedGameOptions } from './extension.js';

export { resourceOutput } from './outputs.js';
export type { ResourceOutputOptions } from './outputs.js';

export { creditResource } from './stock.js';
export type { StockLimit } from './stock.js';

export { catalogueSchema, createCatalogueGame, explainCatalogueProduction } from './catalogue.js';
export type { CatalogueActions, CatalogueContent, CatalogueDefinition, CatalogueState } from './catalogue.js';
