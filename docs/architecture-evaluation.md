> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Architecture evaluation through executable scenarios

Baseline: commit `30ac8e9`; `pnpm verify` passed all 30 existing tests, built-package consumption, and factory execution before changes. The working tree was clean. No applicable AGENTS.md was present. This document starts with the requirements, then records evidence and decisions as the scenarios are implemented.

## Requirements matrix

| Scenario | Existing contracts | Missing mechanics | Definition/state ownership | Time semantics | Numbers / extension question |
| --- | --- | --- | --- | --- | --- |
| A Clicker | Actions, decorators, resources, geometric purchase | Rule-owned click reward | Game supplies fixed reward; standard holdings | Actions at explicit times | Decimal rewards; minimum authoring overhead |
| B Chains/factory | DAG integration, progression, equipment | Stronger scenario assertions | Standard definitions/state | Analytical integration; action boundaries | Decimal polynomial coefficients; branch/merge partition invariance |
| C Workshop | Transactions, economy, simulator | Reserved inputs, jobs, storage, priority | Workshop owns recipes/jobs; standard resources | Completion boundaries; deterministic station priority; blocked output held | Decimal quantities, integer durations; compose validators |
| D Loot | Transactions, decorators, persistence | Weighted rolls, unique generated items, inventory, operation receipts | Loot owns table/roll cursor/items/receipts; shared resources | Scheduled draws with saved chronology | Decimal weights/stats; injected reproducible draws |
| E Research | Costs, transactions, graph validation | Levels, exclusion, external-state conditions | Research owns graph/levels; standard resource costs | Action-time acquisition | Decimal prices; conditions/effects composition |
| F Cards | Modifiers, economy, transactions | Copy costs, owned/equipped activation, levels | Card definitions distinct from holdings and equipment assignment | Action boundaries; replacement per level | Decimal copy/currency amounts; shared stats without shared activation |
| G Prestige | Atomic actions, serialization | Reset eligibility/reward/retention | Each participant resets its own data | Catch up then reset atomically | Decimal run rewards; module-owned reset responsibilities |
| H Event | DAG integration, transactions | Boost expiry/reactivation/event conversion | Event owns deadline/boost history; shared resources | Integrate to expiry/end, then settle boundary | Decimal rates/conversion; interacting temporal coordination |
| I Antimatter | Eight-link DAG, purchases, strict codec, saves | Paid-decade bonuses, logarithmic crunch | Standard aggregate dimensions and retained points; custom reset count | Analytical production, action-time milestones/reset | Starting from ten AM reaches e12009; floor/log10 arithmetic |
| J Singularity | Actions, strict codec, quantities, saves | Exponential self-replication and logarithmic collapse | Standard mass/seeds; custom reset count | Example-owned constant-growth closed form | Starting from one reaches e20000; fractional exponents and atomic overflow |
| K Hybrid | DAG integrator, reservations, costs, strict composition | Supply-triggered jobs, boost/capacity coordination, multi-codec reset | Warehouse v2 and boost v1 codecs under one host; standard resources | Production, expiry, drop, delivery/reservation, then actions | e10000 batches; affordability at integer-ms boundaries |

Specialized implementations will stay in examples unless actual reuse demonstrates a framework responsibility. The suite is not evidence of support for every idle-game model.

## Implemented coverage and evidence

All A–L scenarios are executable. Run `pnpm scenarios` for the complete suite and original factory, or `pnpm scenario <name>` after building. Each scenario includes assertions and is also invoked by the Node test runner. Individual commands and semantics are in [the scenario index](../archive/2026-10-22-before-redesign/examples/scenarios/README.md).

| Scenario | Concrete evidence | Specialized behavior retained in examples |
| --- | --- | --- |
| Clicker | Forged reward rejected; buys cost 10 then 20; only economy/modifiers/production assembled | Five-coin manual reward |
| Chains | Four-producer branch/merge gives 108 ore at t=6; split intervals agree at 1e-45 tolerance; later upgrade gives 892 at t=10 | Game graph/content |
| Workshop | Input reservation, stock competition, output blockage, priority, same-time capacity release, mid-job saves and irregular partitions agree | Recipe/station scheduling and shipment/restock policy |
| Loot | Common/rare rolls store power 3 / 12.5; same draw sequence under partitions; overflow, duplicate equip, unequip/sell/new-drop renewal with full equipment, and receipt retry checked | Loot table, random stream, receipt limits, recycle policy |
| Research | Outside-graph ore requirement, two roots/branches, AND prerequisites, exclusive choices, two levels and atomic refusals | Research graph and composed TypeScript predicates |
| Cards | Bonus transitions produce ore 2, 4, 8, 14, 23; new levels replace earlier bonuses; copy and currency shortages roll back | Card copy/level/equipment representation |
| Prestige | Forty run ore becomes four retained stars; run resources/holdings reset; ownership retained and equipment deactivated; refusing participant rolls back everything | Eligibility/reward formula and reset-participant policy |
| Event | Boost at t=2 expires at t=5; t=10 converts 13 tokens into a total 39 coins; partitions/events/reload agree | Event closure, conversion and no-refresh boost policy |
| Antimatter | Eight dimensions reach 4.1657142857e12009 in 60 seconds from ten AM; paid modifiers, 25 crunches, analytic/partition/save checks | Accelerated balance, dimension milestones and logarithmic reset formula |
| Singularity | One mass becomes 1e20000 in 200 seconds; collapse grants 200 seeds; next second reaches 1e20100 | Self-replication closed form and retained growth formula |
| Hybrid | Continuous e10000 ore supply funds jobs; boost expiry, capacity drop, storage blockage, shipping and reset agree across 20 saved partitioned timelines | One-station integer-ms affordability, fixed item drop, capacity-reduction policy and explicit reset order |

The packed-consumer test now builds the five framework libraries and the community loot extension into local tarballs, installs them offline in a temporary directory, compiles standard decorators, runs explicit/decorated equivalence and save/retry checks, and checks invalid typed dispatch fails compilation. There are no workspace source aliases in that consumer.

## Problems found and actual framework changes

**Strict standard schemas blocked legitimate custom state.** The engine was already generic; changing it would have targeted the wrong boundary. `createGame` could register custom actions but could not preserve a workshop job or rolled loot instance through its closed state parser. `createExtendedGame` now composes the existing standard parser with an application-owned definition/state codec. It retains standard references/invariants and adds a typed `extension` namespace. It initializes extension facts, validates them after every transition/load, preserves typed dispatch, and checks required standard modules. Both the workshop and independently packaged loot extension exercise this boundary; the remaining scenarios reuse it.

**Production simulation and modifier selection were unnecessarily coupled.** Cards and boosts need the same DAG integration with different active sources. `integrateProduction` exposes the existing solver for one constant-modifier interval, accepts a multiplier resolver, and leaves the state's timestamp alone. The standard `continuousProduction` system delegates to it, retaining all previous behavior. Cards/prestige replace the default production system with one resolver-aware system; the event coordinator invokes the integrator once per actual lifetime boundary. No second integration algorithm was added.

**Modifier arithmetic was typed as a production-only concept.** Research needs `gather.reward`, and loot needs `combat.attack`. `resolveModifiers` now owns common add-then-multiply arithmetic. `StatResolver<Context>` registers arbitrary named stats and providers per game, preserves provenance, validates unknown/duplicate IDs and clamps documented bounds after stacking. The standard `resolveStat` delegates to the same arithmetic. Providers own activation and selectors; there is no core switch for cards, trophies, research or boosts.

**An existing useful graph validator was private.** Research needs the same acyclic-reference check already used for standard production/progression. `topologicalOrder` is now exported. This is a small DAG utility, not a generic relation engine.

`standardModules` centralizes the existing content-driven selection so extended games need not copy the list of standard dependencies. The underlying engine, decorator implementation, local runtime and repository contracts were unchanged. No new runtime library dependency or framework package was needed.

## Answers to the architectural questions

| Question | Evidence and decision |
| --- | --- |
| Can third parties add validated definitions/state without engine edits? | Yes: the community loot package uses only public imports, codecs, modules and decorators. |
| Can extensions reuse standard validators? | Yes: standard fields are parsed by `parseGameState`, extension facts by their codec. Strict validation is retained on both sides. |
| Namespaces, shared capabilities, or both? | Both at this scale: resources/producers remain standard shared capabilities; specialized facts live under a typed application-owned `extension`. We did not move all old state into namespaces or weaken it to `Record<string, any>`. |
| Initialization, dependencies and versions? | Codecs initialize/parse extension data; existing module dependency declarations control assembly. Each example declares supported definition/state version 1. Top-level game rulesVersion versions all content. Unknown extension versions and unsupported saves reject. |
| Open statistics? | Yes: combat.attack, gather.reward and production.outputMultiplier use the same resolver with explicit registration. No expression evaluation or recursive stat dependencies. |
| Shared modifiers with separate activation? | Yes: current research/card level, equipped loot/trophy, prestige balance and active boost all select contributions independently, then share stacking/provenance. |
| Shared effects/rewards? | Typed function effects (`grantResource`, `applyEffects`) suffice in research, prestige and event conversion. They execute on an existing transaction draft and finish before events are returned. An effect-handler registry/JSON DSL is not justified yet. |
| Interacting temporal systems? | They need one explicit coordinator for coupled state. Workshop owns shared-stock scheduling; event owns production/expiry/conversion ordering. Running unrelated systems sequentially over a long interval does not solve coupling. |
| Reset responsibility? | Participants own reset/retention of their facts; orchestration owns eligibility, pre-reset reward, explicit order and the transaction. The participant helper remains experimental example code. |
| Does a simple game remain simple? | The clicker uses unchanged `createGame` and a decorated action; no extension codec/stat registry is required for it. Its assembled module IDs are asserted. |

## Alternatives considered

- **Open passthrough schemas:** would accept arbitrary state without validating references/versions. Rejected in favor of composing strict validators.
- **Rewrite every game's full validator:** would duplicate standard balance/producer/equipment invariants. The wrapper reuses them directly.
- **Namespace every framework subsystem immediately:** no evidence yet that this migration cost helps small games. Specialized extension facts are namespaced while stable standard capabilities remain accessible.
- **Put every scenario in core/mechanics:** would promote single-game policies (overflow, receipt eviction, event conversion, research exclusion) prematurely. These remain explicit examples.
- **Universal scheduler/graph/effect/condition language:** the workshop and event need different semantics. We reused the existing integrator and small TypeScript functions, leaving a generic boundary coordinator for further evidence.
- **Singleton random generator with a mutable cursor:** failed transitions and different partitioning could consume different draws. Loot uses a pure indexed stream with the cursor and stream ID in validated state; the stream implementation is supplied by the selected rules/runtime.
- **Store resolved bonuses:** would duplicate derived data and make equip/level/expiry reconciliation harder. Only ownership/level/rolled values/expiry are persisted.

## Supported semantics and limits

Economic arithmetic remains 50-significant-digit decimal with the existing 1e-45 partition regression tolerance; no economic quantity is converted to a native number. Inventory sizes, levels, IDs, times and draw cursors use bounded integer metadata. Aggregate producer counts remain aggregate.

Continuous production is still linear and acyclic. The workshop adds an example of finite jobs, not a general recipe framework. Its jobs reserve inputs at start, complete in priority order, hold output if full, and retry at meaningful boundaries/actions. At each timestamp, delivery and reservation passes repeat in station priority order until stable; reservations can release storage for a completed upstream job immediately. Positive job durations limit each station to at most one delivery and one start at that timestamp, bounding productive passes by twice the station count. Event boosts are example-defined, nonstacking, nonrefreshing while active, clipped to event end. Same-time scheduled facts settle before an action. Workshop/loot cap a call at 100,000 boundaries/drops and reject the entire transition at the budget; no elapsed time is silently discarded. These are not resumable budgeted engine APIs.

Loot saves actual item rolls, cursor, next deadline, stream identity and local receipts. Equipped items still occupy inventory space; `loot.unequip` clears an available slot without deleting its item, then selling it frees space for a new drop. Clearing an empty available slot succeeds. The decorated and explicit registrations expose the same action and typed catalog. A matching stream implementation is required to resume future draws. The demo stream is periodic and not cryptographic. Receipts are bounded at 1,000 and cover only completed local chest actions; duplicate requests still increment state revision. There is no multi-writer idempotency or remote authority. Persistence remains an in-memory string repository plus validated serialization; no durable adapter was requested by the demonstrated cases.

The generic stat resolver handles nonnegative add/multiply contributions and optional post-stack bounds. Provider code handles targets/activation. It does not discover stats from decorator reflection, evaluate formulas or solve stat dependency cycles. Built-in declarative modifier JSON remains limited to outputMultiplier; custom stats use explicit providers. Action catalogs remain author-maintained.

The typed composition helper covers one application-owned extension shape, which can itself be composed from codecs. Independent arbitrary plugin installation, per-plugin migrations, supported-version negotiation and cross-extension reset dependencies are **not proven**. The hybrid now composes two separately owned strict codecs with different definition/state versions (warehouse 2, boost 1), initialization and invariants. It explicitly resets both facts while retaining item ownership and shared stars. This demonstrates static composition and host-owned interaction order under one custom shape, not independently distributed arbitrary plugins or migrations. Prestige also composes specialized reset behavior with standard resource/production/collection capabilities.

## Verification

`pnpm verify` passed after implementation: all workspace builds and strict typechecks, **46 Node tests**, packed external consumers (including the community extension), the original factory and all eight scenarios. The baseline was 30 tests. New assertions cover the scenario behaviors above plus malformed extension definitions/saves, codec composition, stat registration/bounds and integrator contracts. There are no skipped tests or unresolved verification failures in that run. No benchmarks or universal performance claims were added.

Verification on 2026-10-09 after the workshop/loot corrections: `pnpm verify` passed all builds, strict typechecks, **49/49 Node tests**, the packed external consumer, factory and all eight scenarios. The earlier review's offline consumer failure was reproduced: decimal.js 10.6.0 was missing from the accessible cache. After populating the dependency cache and running with access to it, the unchanged offline installation passed; the consumer still uses public package exports without workspace aliases. `git diff --check` also passed.

The added regressions cover the exact workshop review configuration (100 ore, steel/gears capacities of one, a five-second steel-consuming press): 6,000/7,000/8,000 ms boundaries, irregular partitions and resuming a blocked saved job. They also cover full-inventory loot renewal for both registrations, invalid/empty slots, save/load and derived attack bonuses. These fixes remain in the specialized examples and introduce no generic scheduler or inventory API.

## Astronomical and hybrid follow-up

On 2026-10-09, `pnpm verify` passed **75/75 tests**, all builds and strict typechecks, the packed external consumer, factory and all **eleven** scenarios. The external consumer also compiles and executes the new quantity operations through public package exports. `git diff --check` passed. The run used the accessible populated pnpm cache for its unchanged offline consumer installation.

Only two decimal primitives were added to core: `log10()` for positive quantities and `floor()` for logarithmic integer rewards and paid milestones. They are used by the astronomical mini-games and remain independent of any game policy. The engine, decorator implementation, runtime, decimal precision and exponent limits were unchanged. The existing production integrator continues to implement all dimension chains; the singularity's exponential closed form stays in its example.

The stress suite found and reproduced one framework bug: geometric pricing evaluated unused terminal powers, so a two-unit purchase with factor `1e600000` overflowed despite a representable `1e600000` quote. The existing binary geometric sum now avoids those unused products and squares, preserving logarithmic batch complexity and prior tests. No alternative pricing or integration algorithm was introduced.

The current suite covers fractional economic operations and serialization at exponents 10,001 / 50,000 / 500,000 / 999,990 / 999,999,990; production/saves at exponent 1,000,000,000; depth 1/2/8/16/32 analytical chains over twelve irregular partition seeds each; a million aggregate purchases; unrepresentable purchase-count refusal; prestige thresholds at adjacent milliseconds; 25 successive astronomical runs; local-runtime absence catch-up; 20 hybrid action timelines with repeated saves; codec/version and capacity failures; and atomic simulation-budget rollback. Expected integrals and quotes are independently calculated, with the existing relative `1e-45` regression tolerance where rounding applies. No timing threshold or universal performance claim is attached to these tests.

The numeric model is bounded decimal, not layered exponentials: fifty significant digits, exponent range ±1,000,000,000, and checked intermediate arithmetic. Tiny debits can disappear beside astronomical balances; unrepresentable purchased increments reject atomically. `1e1000000001` rejects instead of becoming Infinity. These tests establish usable quantities well beyond e10000, not infinite magnitude or exact accounting at every scale.

## Output capabilities and public authoring API

The [output laboratory](../archive/2026-10-22-before-redesign/examples/scenarios/src/output-lab/README.md) established resources, discrete items, unique unlocks and integral charge through one handler contract. Its initial example-local registry passed 85 tests with all twelve scenarios. Developer ergonomics then became an explicit project priority: authoring should use the framework's typed API and reusable abstractions directly.

Core now exports `defineOutputs`, `OutputRegistry`, `Outputable` and `AbstractOutput`. Registration infers output names and payloads; `outputs.for(context).gold('25')` performs a typed call, `outputs.create.gold('25')` builds a prepared reward, and `emitMany` applies an ordered batch inside an existing engine transaction. Optional class inheritance provides schema/default-cadence plumbing while preserving custom method receivers. Authors do not maintain a separate output catalog or construct transport envelopes for normal calls.

Mechanics provides `resourceOutput` with nonnegative decimal amounts, optional constant/derived capacity and clipping/refusal policies. The [quest quickstart](../archive/2026-10-22-before-redesign/examples/scenarios/src/output-lab/quickstart.ts) uses this helper plus a custom experience class in an ordinary `createGame`, without an extension state codec. The laboratory imports the public API and keeps its specialized inventory, item and skill rules. The registry itself has no Zod dependency or game-specific output switch.

Tests cover direct calls, prepared rewards, ordered batch rollback, class binding, immutable registration snapshots, payload isolation, dynamic resource capacity, astronomical amounts and multiple players. The packed external consumer compiles and executes the inferred API, with negative type assertions for unknown output names and wrong payloads. Runtime schemas and save validation remain active behind this developer-facing API.

Verification on 2026-10-09: `pnpm verify` passed **93/93 tests**, all workspace builds and strict typechecks, the packed external consumers, factory and all twelve scenarios. Numeric boundary regressions and documentation now match the current source exponent range of ±1,000,000,000, including compact saves at `1e1000000000` and atomic overflow/underflow refusal. The arithmetic configuration was preserved. `git diff --check` passed.

The engine and standard continuous-production schema are unchanged. Output calls use the current transaction draft; the caller still owns simulation boundaries, and independent uses outside the engine do not acquire rollback automatically. Arbitrary analytical integration, output dependency graphs and cross-handler reset ordering remain separate concerns.

## Evidence still needed and justified next step

The hybrid closes the first coordination experiment: continuous ore supply, consumption by reserved recipes, an expiring boost, capacity equipment and an explicit multi-codec reset share a single tested chronology. Its supply is monotonic within each segment; ore is uncapped and storage belongs to one forge. It does not establish a universal scheduler. A next focused experiment can introduce multiple competing stations, capped upstream supply and a branching producer chain, then test depletion and capacity changes under the same long/split/save discipline before promoting a coordinator contract.

Static composition of warehouse/event codecs with distinct versions is now demonstrated. Independently packaged codecs with migrations, compatible-version negotiation, shared capability dependencies and reset dependency ordering remain unproven. They still do not justify arbitrary plugin installation or a lifecycle registry without application requirements. A durable adapter should likewise follow a real host application's storage needs.

## Life simulation follow-up

The [life architecture review](life-architecture-review.md) challenges the economy-first authoring model, clock semantics, sequential system composition, external randomness, save validation and event history. It accompanies a tested playable scenario and two new public core primitives rather than claiming these concerns are already solved by producer modules.
