import { LocalSession, MemoryGameRepository } from '@incrementa/runtime-local';
import { makeAtelier } from './game.mjs';

export async function playSample() {
  const repository = new MemoryGameRepository();
  const engine = makeAtelier();
  const completions: string[] = [];
  let now = 0;
  const open = () => LocalSession.open({
    engine, repository, clock: { now: () => now }, key: 'atelier', autoStart: false,
    onTransition(transition) {
      for (const event of transition.events) {
        if (event.type === 'recipe.completed' && event.data['jobId']) completions.push(event.data['jobId']);
      }
    },
  });
  const session = await open();
  const observed: string[] = [];
  session.watch(state => state.resources['ore'] ?? '0', value => observed.push(value));
  await session.dispatch('producer.buy', { producerId: 'extractor', quantity: 1 });
  now = 12_000;
  await session.update(); // 6 ore, then start reserves all 6.
  await session.dispatch('recipe.start', { recipeId: 'smelt' });
  await session.close();

  // The first bar completes at 20s while the workshop is closed.
  now = 24_000;
  const resumed = await open();
  await resumed.dispatch('recipe.start', { recipeId: 'smelt' });
  await resumed.close();

  now = 32_000;
  const finished = await open();
  const result = { observed, completions, stock: finished.snapshot.resources, time: finished.snapshot.time };
  await finished.close();
  return result;
}
