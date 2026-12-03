import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { serializeState } from '@incrementa/runtime-local';
import { playSample } from '../../dist/examples/atelier/demo.mjs';
import { inspectHttp } from '../../dist/tools/inspector-http.mjs';
import { makeAtelier } from '../../dist/examples/atelier/game.mjs';
import { FileGameRepository } from '../../dist/tools/file-repository.mjs';

const cli = fileURLToPath(new URL('../../dist/tools/inspect-cli.mjs', import.meta.url));

test('public TypeScript consumer buys, produces, observes and catches up after reopening', async () => {
  const result = await playSample();
  assert.deepEqual(result.observed, ['0', '6', '0']);
  assert.deepEqual(result.completions, ['job-0', 'job-1']);
  assert.equal(result.stock.ore, '4');
  assert.equal(result.stock.bar, '2');
  assert.equal(result.stock.coins, '0');
  assert.equal(result.time, 32_000);
});

test('file adapter survives a fresh instance; inspector reads but never mutates the save', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'incrementa-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const engine = makeAtelier();
  const initial = engine.createState();
  const input = { producerId: 'extractor', quantity: 1 };
  const state = engine.dispatch(initial, 'producer.buy', input).state;
  const save = serializeState(engine, state);
  const repository = new FileGameRepository(dir);

  assert.equal(await repository.load('atelier'), undefined);
  await repository.save('atelier', serializeState(engine, initial));
  await repository.save('atelier', save);
  assert.equal(await new FileGameRepository(dir).load('atelier'), save);
  await assert.rejects(repository.load('../escape'), /Invalid save key/);
  const args = ['action', 'producer.buy', JSON.stringify(input), join(dir, 'atelier.json')];
  const diagnostic = JSON.parse(execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' }));
  assert.equal(diagnostic.allowed, false);
  assert.equal(diagnostic.code, 'INSUFFICIENT_RESOURCES');
  assert.equal(await readFile(args[3], 'utf8'), save);
  assert.deepEqual(await readdir(dir), ['atelier.json']);

  const bad = spawnSync(process.execPath, [cli, 'action', 'bad', '{'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /valid JSON/);
});

test('inspector validates external JSON definitions and can explain a custom producer', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'incrementa-inspect-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'game.json');
  await writeFile(file, JSON.stringify({
    id: 'outside', rulesVersion: '1', resources: [{ id: 'ore', initialAmount: '0' }],
    producers: [{ id: 'mine', initialOwned: '1', production: { type: 'continuous', outputs: [] } }],
  }));
  const output = execFileSync(process.execPath, [cli, '--game', file, 'production', 'mine'], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output), { producer: 'mine', base: '1', value: '1', contributions: [] });
});

test('local inspector serves its UI and read-only scenario data', async () => {
  const html = await inspectHttp('GET', '/');
  assert.match(await html.text(), /Inspecteur de l’atelier/);
  assert.match(html.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const sample = await (await inspectHttp('GET', '/api/sample')).json();
  assert.equal(sample.stock.bar, '2');
  const query = new URLSearchParams({ id: 'recipe.start', input: '{"recipeId":"smelt"}' });
  const result = await (await inspectHttp('GET', '/api/action?' + query)).json();
  assert.equal(result.code, 'INSUFFICIENT_RESOURCES');
  assert.equal((await inspectHttp('POST', '/api/action')).status, 405);
  assert.equal((await inspectHttp('GET', '/README.md')).status, 404);
});

test('reference authority rejects stale commands and deduplicates retries after commit', async () => {
  const { createAuthority } = await import('../../dist/tools/authority-example.mjs');
  const engine = makeAtelier();
  let record = { save: serializeState(engine, engine.createState()), receipts: [] };
  let queue = Promise.resolve();
  const store = {
    update(transform) {
      const operation = queue.then(() => {
        const { next, value } = transform(record);
        record = next;
        return value;
      });
      queue = operation.catch(() => undefined);
      return operation;
    },
  };
  const submit = createAuthority(engine, { now: () => 10 }, store);
  const buy = {
    id: 'initial-buy', expectedRevision: 0, action: 'producer.buy',
    input: { producerId: 'extractor', quantity: 1 },
  };
  const [first, retry] = await Promise.all([submit(buy), submit(buy)]);
  assert.equal(first.replayed, false);
  assert.equal(retry.replayed, true);
  assert.deepEqual(retry.transition.state, first.transition.state);
  assert.equal(retry.transition.state.producers.extractor.purchased, '1');
  assert.equal(record.receipts.length, 1);
  await assert.rejects(submit({ ...buy, input: { producerId: 'extractor', quantity: 2 } }), { code: 'COMMAND_ID_CONFLICT' });
  await assert.rejects(submit({ ...buy, id: 'different' }), { code: 'STALE_REVISION' });
});
