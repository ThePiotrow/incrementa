import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const pnpm = process.env.npm_execpath;
if (!pnpm) throw new Error('Run this with pnpm verify:pack');
const root = mkdtempSync(join(tmpdir(), 'incrementa-pack-'));
const packages = ['core', 'engine', 'mechanics', 'runtime-local', 'decorators'];
// npm_execpath is a JavaScript entry point with older pnpm and a native executable with pnpm 12.
const invoke = (cwd, ...args) => /\.[cm]?js$/i.test(pnpm)
  ? execFileSync(process.execPath, [pnpm, ...args], { cwd, encoding: 'utf8' })
  : execFileSync(pnpm, args, { cwd, encoding: 'utf8' });
try {
  const dependencies = {};
  for (const name of packages) {
    const target = join(root, name + '.tgz');
    invoke(join(workspace, 'packages', name), 'pack', '--ignore-scripts', '--out', target);
    const files = execFileSync('tar', ['-tzf', target], { encoding: 'utf8' }).trim().split('\n');
    const manifest = JSON.parse(execFileSync('tar', ['-xOzf', target, 'package/package.json'], { encoding: 'utf8' }));
    assert.equal(manifest.name, '@incrementa/' + name);
    for (const target of Object.values(manifest.exports['.'])) {
      assert.ok(files.includes('package/' + target.slice(2)), 'missing packed export: ' + target);
    }
    for (const version of Object.values(manifest.dependencies ?? {})) {
      assert.ok(!version.startsWith('workspace:'), 'workspace version not resolved in pack');
    }
    dependencies[manifest.name] = 'file:' + target;
  }
  const consumer = join(root, 'consumer');
  mkdirSync(consumer);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }));
  // Resolve unpublished cross-package versions to the very same local tarballs.
  writeFileSync(join(consumer, 'pnpm-workspace.yaml'), 'overrides:\n' +
    Object.entries(dependencies).map(([name, tarball]) => `  ${JSON.stringify(name)}: ${JSON.stringify(tarball)}`).join('\n') + '\n');
  writeFileSync(join(consumer, 'fixtures.mjs'), `
    import assert from 'node:assert/strict';
    import { quantity } from '@incrementa/core';
    import { GameEngine } from '@incrementa/engine';
    import { createGame } from '@incrementa/mechanics';
    import { LocalSession, MemoryGameRepository } from '@incrementa/runtime-local';
    import { Action } from '@incrementa/decorators';
    const engine = createGame({ id: 'pack-check', rulesVersion: '1' });
    assert.ok(engine instanceof GameEngine);
    assert.equal(quantity('0.1').add('0.2').toString(), '0.3');
    assert.equal(typeof Action, 'function');
    const session = await LocalSession.open({
      engine, clock: { now: () => 1 }, repository: new MemoryGameRepository(), key: 'demo', autoStart: false,
    });
    assert.equal(session.snapshot.time, 1);
    await session.close();
  `);
  writeFileSync(join(consumer, 'types.mts'), `
    import type { GameContent } from '@incrementa/mechanics';
    import { createGame } from '@incrementa/mechanics';
    const game = { id: 'types-check', rulesVersion: '1' } satisfies GameContent;
    createGame(game).createState();
  `);
  invoke(consumer, 'install', '--ignore-scripts', ...process.argv.slice(2));
  execFileSync(process.execPath, ['fixtures.mjs'], { cwd: consumer, stdio: 'inherit' });
  execFileSync(process.execPath, [
    join(workspace, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', '--strict',
    '--noEmit', '--target', 'ES2022', '--module', 'NodeNext', 'types.mts',
  ], { cwd: consumer, stdio: 'inherit' });
  console.log('5 distributions: clean install, public imports, consumer types and runtime passed.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
