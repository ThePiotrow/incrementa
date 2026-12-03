> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Observable local sessions

`LocalSession` owns one player's local state and connects the deterministic engine to a frontend. It is independent of React, Vue or any other UI framework. `LocalRuntime` remains available with its existing save-on-every-operation behavior.

```ts
import { BrowserGameRepository, LocalSession, SystemClock } from '@incrementa/runtime-local';

const session = await LocalSession.open({
  engine,
  clock: new SystemClock(),
  repository: new BrowserGameRepository(window.localStorage),
  key: 'my-game.player',
  updatesPerSecond: 20,
  autosaveMs: 5000,
  onError: error => console.error(error),
});

const stop = session.watch(
  state => state.resources['gold'],
  amount => { goldLabel.textContent = amount ?? '0'; },
);

await session.dispatch('producer.buy', { producerId: 'mine', quantity: 1 });
stop();
await session.close();
```

Opening loads or creates a state, catches up elapsed time, and saves before returning. The default is to start scheduling immediately. Use `autoStart: false` to manage scheduling explicitly or to run deterministic tests. The clock and one-shot `SessionScheduler` are injectable; neither belongs to the engine.

## Cadences and lifecycle

`updatesPerSecond` defaults to 20 and controls the requested delay between automatic in-memory updates. `autosaveMs` defaults to 5000 and controls a separate checkpoint loop. Each loop waits for its operation to finish before scheduling again: these are target cadences, not real-time guarantees. Slow storage, expensive simulation, or a suspended browser can delay them. Updates use elapsed clock time rather than counting ticks, so delayed callbacks retain production.

- `update()` advances and publishes without writing a save.
- `dispatch(id, input)` captures input, advances to execution time, validates the action, saves, then publishes. Refused actions or rejected saves leave the preceding in-memory state intact.
- `save()` catches up to execution time, saves, then publishes.
- `pause()` cancels future callbacks. Queued operations finish, manual operations remain available, and elapsed economic time continues.
- `start()` starts or resumes both loops and queues an immediate catch-up. Repeated starts do not duplicate loops.
- `close()` pauses, drains preceding work, saves, and clears subscriptions. It rejects new operations while closing and after success. If saving fails, the paused session remains usable and closing can be retried.

Operations share one promise queue. A rejected operation does not poison later work. A backwards clock is rejected by the engine; the session does not silently change economic time. Timer and subscriber exceptions are available in `lastError` and forwarded to optional `onError`. Explicit operation failures reject their returned promise. An observer failure never rejects an already committed action.

## Snapshots, selectors and Proxy views

`subscribe(listener)` immediately delivers a deeply immutable snapshot, then a new snapshot after each changed commit. It returns an unsubscribe function. `watch(select, listener, equals?)` adds value comparison (`Object.is` by default). Use primitive selections or a custom comparator for structured results. Selectors run at each publication; automatic dependency tracking is not implemented.

`snapshot` returns an independent mutable copy. `view` is a stable read-only Proxy facade:

```ts
const resources = session.view.resources;
await session.update();
console.log(resources['gold']); // resolves against the current committed state
```

Nested handles are cached by path, so holding a resource/producer object does not retain an old transaction draft. Arrays support read operations and iteration. Handles refer to paths, not entity identities: holding an array element handle follows that index after reorder. Reading a primitive produces an ordinary value; destructuring a balance does not make it live. Use subscriptions to request frontend updates. Property descriptors expose immutable snapshot values. Mutations through the facade throw; UI commands go through `dispatch`.

Proxy objects are not simulation state or saved state. Use `snapshot` when an independent value is needed. The engine and its production integrator continue working on plain JSON drafts.

## Browser persistence and visibility

`BrowserGameRepository` accepts a Storage-shaped object explicitly. Imports work in Node without browser globals. Storage failures, including unavailable storage and quota errors, propagate. The adapter relies on the atomic replacement behavior of `localStorage.setItem`; a custom adapter must likewise reject without partially committing.

Connect `visibilitychange` in the frontend: pause and request a save when hidden; resume when visible. Explicitly catch save failures. A last-moment async save cannot be guaranteed during tab/process termination; periodic checkpoints and immediate purchase saves bound that risk. The library does not install global DOM listeners.

Use one owner per save key. This version has no coordination between tabs/devices, server authority, conflict resolution, command deduplication or anti-cheat protection. Local time and saved data are player-controlled. The [local garden](../archive/2026-10-22-before-redesign/examples/scenarios/src/local-garden/README.md) is a complete browser example with a separately testable game definition.
