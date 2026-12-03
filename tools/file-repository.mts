import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GameRepository } from '@incrementa/runtime-local';

/** Node example adapter. One writer; a completed write replaces a save atomically. */
export class FileGameRepository implements GameRepository {
  constructor(private readonly directory: string) {}

  private path(key: string) {
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(key)) throw new Error('Invalid save key');
    return join(this.directory, `${key}.json`);
  }

  async load(key: string): Promise<string | undefined> {
    const file = this.path(key);
    try { return await readFile(file, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  }

  async save(key: string, value: string): Promise<void> {
    const destination = this.path(key);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = `${destination}.${randomUUID()}.tmp`;
    await writeFile(temporary, value, { flag: 'wx', mode: 0o600 });
    try { await rename(temporary, destination); }
    finally { await rm(temporary, { force: true }); }
  }
}
