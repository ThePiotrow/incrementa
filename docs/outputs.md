> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Authoring rewards and outputs

Write the rule the way you would describe the reward:

```ts
const reward = rewards.for(context);
reward.gold('25');
reward.xp('10');
```

Your game chooses these names and their behavior. Define outputs once, then call typed methods from actions and systems. The framework handles registration, payload parsing, method binding and resource limits.

```ts
import { defineOutputs } from '@incrementa/core';
import { resourceOutput } from '@incrementa/mechanics';
import type { GameDefinition, GameState } from '@incrementa/mechanics';

const rewards = defineOutputs<GameState, GameDefinition>()({
  gold: resourceOutput({
    resourceId: 'gold',
    capacity: '100',
    overflow: 'clip',
  }),
});

// Inside an Incrementa action's run(context) or system's advance(context, target):
// const reward = rewards.for(context);
// reward.gold('25');
```

The output name and its parameter type are inferred from registration. `reward.gold(25)` and `reward.unknown('25')` fail typechecking. You do not maintain a second output catalog or write a discriminator/payload envelope for ordinary calls. The [complete quest quickstart](../archive/2026-10-22-before-redesign/examples/scenarios/src/output-lab/quickstart.ts) uses a capped gold reward and a custom experience class with `createGame` and `defineAction`. No custom state codec is required for that game.

## Built-in resource output

`resourceOutput({ resourceId, capacity?, overflow? })` accepts a nonnegative decimal string. Without a capacity it grants the full amount. With a capacity, the default `reject` policy raises `OUTPUT_FULL` if the amount does not fit; `clip` grants available space and reports the discarded amount. A capacity may be a decimal string or a function of the current readonly action context. Existing stock above a derived capacity raises `CAPACITY_IN_USE` rather than silently deleting it.

The resource must exist in the game definition. Economic arithmetic stays decimal, including values above e10000. Fifty-digit precision still applies. For games with an extended state/definition, pass those types to `resourceOutput<State, Definition>` when a capacity callback uses their custom fields.

## Custom objects or classes

`Outputable<State, Definition, Payload>` is the public behavior contract. A handler supplies a payload schema and `apply(context, payload)`; it may additionally supply `validate(payload, definition)`, `cadences` and descriptive `amountKind` metadata. The default cadence is discrete. An input schema can be Zod or any synchronous object implementing `parse(input: unknown)`.

A class can extend `AbstractOutput<State, Definition, Payload>`:

```ts
import { AbstractOutput, quantity } from '@incrementa/core';
import type { ActionContext } from '@incrementa/core';
import { amountSchema } from '@incrementa/mechanics';
import type { GameDefinition, GameState } from '@incrementa/mechanics';

class ExperienceOutput extends AbstractOutput<GameState, GameDefinition, string> {
  constructor(private readonly multiplier: string) {
    super(amountSchema);
  }

  override apply({ state }: ActionContext<GameState, GameDefinition>, amount: string) {
    const accepted = quantity(amount).mul(this.multiplier);
    state.resources['xp'] = quantity(state.resources['xp']!).add(accepted).toString();
    return { accepted: accepted.toString(), discarded: '0' };
  }
}
```

Register `xp: new ExperienceOutput('2')` beside `gold`, then use `rewards.for(context).xp('10')`. A plain object with a schema and `apply` works identically, with contextual state/payload typing. Classes retain their method receiver. Handler instances are shared across players: put immutable configuration in the class and player-specific facts in `context.state`.

## Prepared rewards and batches

When a rule needs a reusable reward description, construct it through the typed factory:

```ts
const questReward = rewards.create.gold('25');
// Inside an action:
// rewards.emit(context, questReward);
// rewards.emitMany(context, [questReward, rewards.create.gold('5')]);
```

Factories validate payload shape and copy it. Registration snapshots the handler table and binds its methods, so replacing the caller's registration entries does not change an existing registry. Reference checks and dynamic capacity checks still run at emission time.

All calls apply to the supplied engine transaction draft. A thrown error aborts the surrounding action/advance, including earlier outputs and passive catch-up. `emitMany` applies in order and does not open an independent transaction; use it within engine actions/systems. Do not catch a business refusal inside an action if the intended behavior is to roll back that action. Outside the engine these methods are ordinary mutations without rollback.

## Timing and adapters

`rewards.for(context, 'continuous')` requires the selected handler to support continuous emission. A resource helper accepts fractional amounts; an item or unlock handler can remain discrete-only. The caller still selects the interval or cycle boundaries. An output handler does not turn arbitrary loot into an analytically integrable production chain.

`OutputRegistry.parse`, `validate` and `emit` remain available for external data adapters and persisted reward plans. They enforce known names, payload schemas and allowed cadence. Their data representation is internal to this authoring API; saved state continues through Incrementa's standard serialization validation. Handler classes themselves are not player state.

The [output laboratory](../archive/2026-10-22-before-redesign/examples/scenarios/src/output-lab/README.md) uses these public APIs for resources, generated items, unique skills and charge, with tests for limits, retries, save/load, partition consistency and rollback. The packed-consumer test checks the API, inferred names/payloads and class handlers from installed tarballs outside the workspace.
