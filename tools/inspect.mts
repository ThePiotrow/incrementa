import { readFile } from 'node:fs/promises';
import type { GameEngine } from '@incrementa/engine';
import { createGame, explainCatalogueProduction, explainProduction } from '@incrementa/mechanics';
import type { GameDefinition, GameState } from '@incrementa/mechanics';
import { deserializeState } from '@incrementa/runtime-local';
import { makeAtelier } from '../examples/atelier/game.mjs';

const usage = 'Usage: pnpm inspect [--game CONTENT.json] [status [SAVE] | production PRODUCER [SAVE] | action ACTION JSON [SAVE]]';

async function diagnose<S extends GameState, D extends GameDefinition, A extends object>(
  engine: GameEngine<S, D, A>, command: string, options: string[], save: string | undefined,
  explain: (producerId: string, state: S) => object,
) {
  const state = save === undefined ? engine.createState() : deserializeState(engine, await readFile(save, 'utf8'));

  switch (command) {
    case 'status':
      return { game: state.gameId, time: state.time, resources: state.resources, modules: engine.moduleIds };
    case 'production':
      return { producer: options[0]!, ...explain(options[0]!, state) };
    case 'action': {
      let input: unknown;
      try { input = JSON.parse(options[1]!); }
      catch { throw new Error('Action input must be valid JSON'); }
      return { action: options[0]!, ...engine.availabilityUnknown(state, options[0]!, input) };
    }
    default:
      throw new Error(usage);
  }
}

export async function inspect(args: string[]): Promise<object | string> {
  const source = args[0] === '--game' ? args[1] : undefined;
  if (args[0] === '--game' && !source) throw new Error(usage);
  const [command = 'status', ...options] = source ? args.slice(2) : args;
  if (command === '--help' && options.length === 0) return usage;
  const required = command === 'status' ? 0 : command === 'production' ? 1 : command === 'action' ? 2 : -1;
  if (required < 0 || options.length < required || options.length > required + 1) throw new Error(usage);
  const save = options[required];
  if (source !== undefined) {
    const engine = createGame(JSON.parse(await readFile(source, 'utf8')) as unknown);
    return diagnose(engine, command, options, save, (producer, state) =>
      explainProduction(engine.definition, state, producer));
  }
  const engine = makeAtelier();
  return diagnose(engine, command, options, save, (producer, state) =>
    explainCatalogueProduction(engine.definition, state, producer));
}
