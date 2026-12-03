import type { DeepReadonly, GameModule } from '@incrementa/core';
import type { GameDefinition, GameState } from './model.js';
import { economyModule } from './economy.js';
import { modifiersModule, productionModule } from './production.js';
import { progressionModule } from './progression.js';
import { equipmentModule } from './equipment.js';

/** Standard content determines which optional mechanics participate. */
export function standardModules(definition: DeepReadonly<GameDefinition>): GameModule<GameState, GameDefinition>[] {
  const modules = [economyModule, modifiersModule];
  if (definition.producers.length) modules.push(productionModule);
  if (definition.nodes.length || definition.upgrades.length) modules.push(progressionModule);
  if (definition.slotGroups.length || definition.collectibles.length) modules.push(equipmentModule);
  return modules;
}
