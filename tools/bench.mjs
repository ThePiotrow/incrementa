import { performance } from 'node:perf_hooks';
import { advanceTimeline, createTimeline } from '@incrementa/core';
import { createGame } from '@incrementa/mechanics';

function benchmark(label, count, makeScenario) {
  const times = [];
  let result;
  for (let i = 0; i <= 5; i++) {
    const run = makeScenario();
    const start = performance.now();
    result = run();
    if (i !== 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return { label, count, medianMs: Number(times[2].toFixed(3)), result };
}

const queue = benchmark('preplanned deadlines', 5000, () => {
  const timeline = createTimeline();
  // Hydrate an already sorted valid queue: insertion cost is deliberately not measured here.
  timeline.queue = Array.from({ length: 5000 }, (_, i) => ({ at: i + 1, sequence: i, value: i }));
  timeline.nextSequence = timeline.queue.length;
  return () => advanceTimeline(timeline, 5000, () => {});
});

const chain = benchmark('continuous production', 100, () => {
  const engine = createGame({
    id: 'benchmark', rulesVersion: '1', resources: [{ id: 'ore', initialAmount: '0' }],
    producers: Array.from({ length: 100 }, (_, i) => ({
      id: 'producer-' + i, initialOwned: '1',
      production: {
        type: 'continuous',
        outputs: [{ target: { type: 'resource', id: 'ore' }, amountPerSecondPerUnit: '1' }],
      },
    })),
  });
  const start = engine.createState();
  return () => engine.advanceTo(start, 3600_000).state.resources.ore;
});
console.log(JSON.stringify({ node: process.version, benchmarks: [queue, chain] }, null, 2));
