> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Framework scope and example-only mechanics

The original vertical slice is now exercised by twelve contrasting scenarios. This expands the evidence and a few composition contracts, not the promise of a complete idle-game framework. See the [architecture evaluation](architecture-evaluation.md).

| Supported now | Deferred / extension boundary |
| --- | --- |
| Resource purchases, geometric multi-buy | Other cost rules can be implemented as actions/helpers |
| Continuous acyclic producer chains | Cycles, discrete recipes, depletion, caps need explicit simulation semantics |
| Nonnegative add/multiply output modifiers; open registered stats/providers | Replacement/priority, formula evaluation and stat dependencies remain unsupported |
| ID/category/all/none tag selectors | Instance/relation/custom selectors need validated resolver extensions |
| One-off upgrades through progression nodes | Upgrade levels/cards, general conditions and all/any/not composition need new content/schema support |
| Prerequisite DAG and monotonic slot rewards | Exclusive branches, reset/retention, decreasing capacity need new invariants |
| Owned collectible instances, equip/unequip/replacement | Loot, inventory capacity, rolled values, equipment sets are separate mechanics |
| Action-time bonus boundaries | Temporary boosts and timed trophy lifetimes need timed boundary orchestration |
| Local snapshots, memory/localStorage adapters, observable sessions and independent display/save cadences | Cross-tab ownership, database/server adapters and network reconciliation remain unsupported |
| Synchronous explicit/decorated actions | External I/O and trusted randomness belong in runtime orchestration |
| Typed action catalog supplied by author; standard/custom codec composition | Automatic catalog inference and dynamic arbitrary-plugin installation are not implemented |

Custom action/module/system contracts are real extension points. The standard content schema deliberately rejects unknown mechanics; it does not pretend to load arbitrary handler names. `createExtendedGame` composes it with a custom typed definition/state codec without loosening either validator. Fully independent content can still use `GameEngine` directly. The built-in modifier JSON stays limited to production; arbitrary registered stats/providers live in TypeScript.

The examples implement one finite-job workshop, one loot model, research/card levels, a participant-based prestige reset, and one boost/event timeline. They remain specialized code under `examples`, not generic official modules. Their explicit policies and limits are documented per scenario. The unchanged DAG integrator is exposed so example coordinators can split at real boundaries without duplicating continuous mathematics.

The astronomical examples exercise decimal values beyond `1e10000`, including production and persistence at `1e1000000000`. This does not change the bounded fifty-significant-digit policy or provide layered exponentials. Exponential self-replication is an example-owned closed-form system, not a standard production cycle. The hybrid composes two strict codecs with different versions and coordinates supply, jobs, boosts, equipment capacity and reset; arbitrary plugin lifecycle/migrations and a general coupled scheduler remain unsupported.

There is a small browser garden example and a framework-independent frontend session API. There is no NestJS integration, authoritative HTTP/WebSocket server, authentication, SQL/MongoDB adapter, combat simulator, general relation graph, generic event reactions, save migration, or offline networking protocol. Stat dependency graphs, discrete machine cohorts, decreasing equipment capacity and simultaneous cross-module consumption/production still need further evidence.

Single-writer local operation has no anti-cheat authority. A future authoritative runtime must provide trusted time, player identity, concurrency control, transactionally persisted commands/results and explicit replay policy. Historical offline purchase times cannot be proven from client timestamps. Domain events here are informational facts, not durable external notification delivery.

ESM imports and declarations are provided. CommonJS exports and legacy decorators are not supported. The namespace and legal license remain undecided; publication/release automation is not configured.

## Evidence from the life scenario

The core now includes a logical deadline queue with pause semantics and a state-owned, versioned PRNG. These helpers do not constitute a global coupled scheduler, a generic decision/relationship system, save migrations or trusted randomness. The [life scenario](../archive/2026-10-22-before-redesign/examples/scenarios/src/life/README.md) implements those domain rules through `GameEngine` directly and supplies a static browser preview. Its [architecture review](life-architecture-review.md) documents criticisms, concrete examples, implemented solutions and intentionally deferred work. Standard mechanics remain optional and nonnegative; a game's domain codec can model liabilities and bounded gauges without changing producer semantics.
