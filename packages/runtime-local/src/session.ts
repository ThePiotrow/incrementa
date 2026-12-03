import { copyData, freezeData, ValidationError } from '@incrementa/core';
import type { DeepReadonly, DefinitionIdentity, StateIdentity, Transition } from '@incrementa/core';
import type { GameEngine } from '@incrementa/engine';
import { deserializeState, serializeState } from './index.js';
import type { Clock, GameRepository } from './index.js';
import { liveView } from './view.js';
import { observedTime } from './observed-time.js';

export type CommittedTransition<S> = { readonly state: DeepReadonly<S>; readonly events: Transition<S>['events'] };

export interface SessionScheduler {
  /** Schedule once. Cancellation must prevent a callback that has not started. */
  schedule(callback: () => void, delayMs: number): () => void;
}
const scheduler: SessionScheduler = {
  schedule(callback, delayMs) {
    const timer = setTimeout(callback, delayMs);
    return () => clearTimeout(timer);
  },
};

export interface LocalSessionOptions<S extends StateIdentity, D extends DefinitionIdentity, A extends object> {
  readonly engine: GameEngine<S, D, A>;
  readonly clock: Clock;
  readonly repository: GameRepository;
  readonly key: string;
  readonly updatesPerSecond?: number;
  readonly autosaveMs?: number;
  readonly autoStart?: boolean;
  readonly scheduler?: SessionScheduler;
  /** Observe committed changes, including the catch-up during open(). */
  readonly onTransition?: (transition: CommittedTransition<S>) => void;
  readonly onError?: (error: unknown) => void;
}

/** Single local owner. Ticks publish in memory; actions and checkpoints save before commit. */
export class LocalSession<S extends StateIdentity, D extends DefinitionIdentity, A extends object> {
  private queue: Promise<unknown> = Promise.resolve();
  private state: DeepReadonly<S>;
  private readonly listeners = new Set<(state: DeepReadonly<S>) => void>();
  private readonly transitionListeners = new Set<(transition: CommittedTransition<S>) => void>();
  private readonly timers = new Set<() => void>();
  private generation = 0;
  private running = false;
  private closing = false;
  private closeResult: Promise<void> | undefined;
  private error: unknown;
  readonly view: DeepReadonly<S>;

  private constructor(private readonly options: LocalSessionOptions<S, D, A>, state: S) {
    this.state = freezeData(copyData(state));
    this.view = liveView<S>(() => this.state as S);
  }

  static async open<S extends StateIdentity, D extends DefinitionIdentity, A extends object>(options: LocalSessionOptions<S, D, A>): Promise<LocalSession<S, D, A>> {
    const hz = options.updatesPerSecond ?? 20;
    const autosave = options.autosaveMs ?? 5000;
    if (!Number.isFinite(hz) || hz < 1000 / 2_147_483_647 || hz > 1000) throw new ValidationError('updatesPerSecond', 'expected a timer-safe frequency <= 1000');
    if (!Number.isSafeInteger(autosave) || autosave < 1 || autosave > 2_147_483_647) throw new ValidationError('autosaveMs', 'expected positive timer-safe integer milliseconds');
    const serialized = await options.repository.load(options.key);
    const state = serialized === undefined ? options.engine.createState(observedTime(options.clock)) : deserializeState(options.engine, serialized);
    const session = new LocalSession({ ...options }, state);
    await session.save();
    if (options.autoStart ?? true) session.start();
    return session;
  }

  get snapshot(): S { return copyData(this.state) as S; }
  get isRunning(): boolean { return this.running; }
  /** Timer/subscriber failures remain visible; explicit operations also reject their promise. */
  get lastError(): unknown { return this.error; }

  private report(error: unknown): void {
    this.error = error;
    try { this.options.onError?.(error); } catch { /* Error handlers cannot break the operation queue. */ }
  }

  private install(transition: Transition<S>): void {
    const { state, events } = transition;
    const previous = this.state;
    this.state = freezeData(copyData(state));
    if (previous.revision === state.revision && previous.time === state.time) return;
    for (const listener of [...this.listeners]) {
      try { listener(this.state); } catch (error) { this.report(error); }
    }
    if (this.options.onTransition || this.transitionListeners.size) {
      const committed = Object.freeze({ state: this.state, events: freezeData(copyData(events)) });
      const listeners = [...this.transitionListeners];
      if (this.options.onTransition) listeners.unshift(this.options.onTransition);
      for (const listener of listeners) {
        // Do not await observers: an observer may enqueue another operation.
        try { void Promise.resolve(listener(committed)).catch(error => this.report(error)); }
        catch (error) { this.report(error); }
      }
    }
  }

  /** Observe later committed changes (no immediate callback and no event replay). */
  subscribeTransitions(listener: (transition: CommittedTransition<S>) => void): () => void {
    if (this.closing) throw new Error('Session is closed');
    this.transitionListeners.add(listener);
    return () => { this.transitionListeners.delete(listener); };
  }

  /** Subscribers receive immutable snapshots, immediately and after each committed change. */
  subscribe(listener: (state: DeepReadonly<S>) => void): () => void {
    if (this.closing) throw new Error('Session is closed');
    this.listeners.add(listener);
    try { listener(this.state); } catch (error) { this.report(error); }
    return () => { this.listeners.delete(listener); };
  }

  /** Explicit selectors avoid framework-specific dependency tracking. */
  watch<T>(select: (state: DeepReadonly<S>) => T, listener: (value: T) => void, equals: (a: T, b: T) => boolean = Object.is): () => void {
    let initialized = false;
    let previous: T;
    return this.subscribe(state => {
      const value = select(state);
      if (!initialized || !equals(previous, value)) {
        initialized = true;
        previous = value;
        listener(value);
      }
    });
  }

  private enqueue(operation: () => Promise<Transition<S>>): Promise<Transition<S>> {
    if (this.closing) return Promise.reject(new Error('Session is closed'));
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private advance(persist: boolean): Promise<Transition<S>> {
    return this.enqueue(async () => {
      const transition = this.options.engine.advanceTo(this.snapshot, observedTime(this.options.clock, this.state.time));
      if (persist) await this.options.repository.save(this.options.key, serializeState(this.options.engine, transition.state));
      this.install(transition);
      return transition;
    });
  }

  /** Advance by elapsed time, with no persistence write. */
  update(): Promise<Transition<S>> { return this.advance(false); }
  /** Catch up and persist. A rejected save preserves the previous in-memory state. */
  save(): Promise<Transition<S>> { return this.advance(true); }

  dispatch<K extends keyof A & string>(id: K, input: A[K]): Promise<Transition<S>> {
    const captured = copyData(input);
    return this.enqueue(async () => {
      const transition = this.options.engine.dispatch(this.snapshot, id, captured, observedTime(this.options.clock, this.state.time));
      await this.options.repository.save(this.options.key, serializeState(this.options.engine, transition.state));
      this.install(transition);
      return transition;
    });
  }

  private loop(delay: number, operation: () => Promise<unknown>, generation: number): void {
    if (!this.running || this.generation !== generation) return;
    const cancel = (this.options.scheduler ?? scheduler).schedule(() => {
      this.timers.delete(cancel);
      if (!this.running || this.generation !== generation) return;
      void operation().catch(error => this.report(error)).finally(() => this.loop(delay, operation, generation));
    }, delay);
    this.timers.add(cancel);
  }

  /** Start/resume scheduling. Resuming catches up elapsed time; pause does not freeze the economy. */
  start(): void {
    if (this.closing) throw new Error('Session is closed');
    if (this.running) return;
    this.running = true;
    const generation = ++this.generation;
    this.loop(1000 / (this.options.updatesPerSecond ?? 20), () => this.update(), generation);
    this.loop(this.options.autosaveMs ?? 5000, () => this.save(), generation);
    void this.update().catch(error => this.report(error));
  }

  /** Stop future timers. Already queued operations finish; elapsed production is retained. */
  pause(): void {
    this.running = false;
    this.generation++;
    for (const cancel of this.timers) cancel();
    this.timers.clear();
  }

  /** Stop timers, drain operations and save. A failed close can be retried. */
  close(): Promise<void> {
    if (this.closeResult) return this.closeResult;
    this.pause();
    const saved = this.save();
    this.closing = true;
    this.closeResult = saved.then(() => { this.listeners.clear(); this.transitionListeners.clear(); }, error => {
      this.closing = false;
      this.closeResult = undefined;
      throw error;
    });
    return this.closeResult;
  }
}
