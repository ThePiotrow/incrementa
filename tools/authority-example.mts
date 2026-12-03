import { isDeepStrictEqual } from 'node:util';
import { copyData, DomainError, ValidationError } from '@incrementa/core';
import type { DefinitionIdentity, StateIdentity, Transition } from '@incrementa/core';
import type { GameEngine } from '@incrementa/engine';
import { deserializeState, serializeState } from '@incrementa/runtime-local';
import type { Clock } from '@incrementa/runtime-local';

export interface Command {
  id: string;
  expectedRevision: number;
  action: string;
  input: unknown;
}
interface Receipt<S> {
  command: Command;
  transition: Transition<S>;
}
export interface GameRecord<S> {
  save: string;
  receipts: readonly Receipt<S>[];
}

/** Already scoped to one authorized save. The host must commit state and receipts together. */
export interface TransactionStore<S> {
  update<T>(transform: (record: GameRecord<S>) => { next: GameRecord<S>; value: T }): Promise<T>;
}

/** Reference server command boundary; not an HTTP endpoint or a database adapter. */
export function createAuthority<S extends StateIdentity, D extends DefinitionIdentity, A extends object>(
  engine: GameEngine<S, D, A>, clock: Clock, store: TransactionStore<S>,
) {
  return async (request: Command): Promise<{ replayed: boolean; transition: Transition<S> }> => {
    const command: Command = copyData({
      id: request.id, expectedRevision: request.expectedRevision, action: request.action, input: request.input,
    });
    if (typeof command.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(command.id)) {
      throw new ValidationError('command.id', 'Invalid command ID');
    }
    if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0 ||
        typeof command.action !== 'string' || command.action.length > 128) {
      throw new ValidationError('command', 'Invalid revision or action');
    }

    return store.update<{ replayed: boolean; transition: Transition<S> }>(record => {
      const previous = record.receipts.find(receipt => receipt.command.id === command.id);
      if (previous) {
        if (!isDeepStrictEqual(previous.command, command)) throw new DomainError('COMMAND_ID_CONFLICT', 'Command ID already used');
        return { next: record, value: { replayed: true, transition: copyData(previous.transition) } };
      }
      const state = deserializeState(engine, record.save);
      if (command.expectedRevision !== state.revision) {
        throw new DomainError('STALE_REVISION', 'Reload the latest state before issuing a new command');
      }
      const now = clock.now();
      if (!Number.isSafeInteger(now) || now < 0) throw new ValidationError('clock', 'Invalid server time');
      const transition = engine.dispatchUnknown(state, command.action, command.input, Math.max(state.time, now));
      const next = {
        save: serializeState(engine, transition.state),
        receipts: [...record.receipts, { command, transition: copyData(transition) }],
      };
      return { next, value: { replayed: false, transition } };
    });
  };
}
