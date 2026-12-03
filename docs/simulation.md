> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Numbers and simulation

Every economic calculation uses `Quantity`, an immutable wrapper around a private decimal.js constructor. Precision is **50 significant decimal digits**, with **round-half-even** on input normalization and arithmetic. Accepted nonzero magnitudes have decimal exponents from **−1,000,000,000 to +1,000,000,000**. Decimal/scientific strings are limited to 2,048 characters; `NaN`, infinity, hexadecimal, whitespace, and native numeric quantities are rejected. Nonzero underflow, overflow and division by zero throw `ValidationError`. A failed numeric operation never returns a partially applied engine transition.

State stores canonical decimal strings. Costs, balances, rates and modifier values share this representation. No conversion through a JavaScript number occurs for economic arithmetic. Numbers are used only for bounded metadata: safe-integer milliseconds/revisions, purchase batch counts, slot indices/capacities and array degrees. Decimal elapsed seconds come from the safe-integer millisecond difference divided by 1,000.

Balances, generated holdings and rates may be fractional. Purchased counts must be integral; actions accept integer purchase batches from 1 to 1,000,000. Purchasing fails with `QUANTITY_PRECISION` if the exact integer increment cannot be retained. There is no currency-cent rounding or resource cap. Negative balances/rates/modifier values are rejected by the standard schemas; the arithmetic wrapper itself supports negative intermediates for subtraction and comparisons.

Precision is bounded, not arbitrary exactness: adding `1` to `1e400` has no effect. A cost far below a balance's retained precision may likewise leave the stored balance unchanged. Extremely large purchased counts may be unable to represent another small purchase. Choose currency scales/rules appropriate to the retained precision; this model does not claim exact accounting for every tiny transaction at unlimited magnitude. Input normalization can round away digits beyond the fiftieth.

Geometric costs use exponentiation for prior purchase history and a binary geometric sum for a batch, avoiding cancellation from `(factor^n - 1)/(factor - 1)` near factor 1. Runtime grows logarithmically with batch size. Factor 1 is supported; factors below 1 are rejected.

Production supports nonnegative, **linear continuous acyclic graphs** with aggregate fractional producer holdings. A producer's outgoing rate equals its current total holdings × output rate × resolved output multiplier. Multipliers remain constant during an advance interval. Producer creation is continuous, not integer spawning.

For A creating B at constant rate `r`, and B producing C at rate `p` per unit:

```text
B(t) = B₀ + r t
ΔC   = p B₀ t + p r t² / 2
```

The implementation visits a topological order, integrates polynomial coefficients along each edge, and evaluates each resulting polynomial at elapsed seconds. Branching, merging, multiple outputs, and longer DAGs are supported. All cycles, including zero-rate cycles, are rejected. Work scales with graph edges/depth and active sources, never with the number of owned producers. Extremely deep/dense definitions still cost more work; this is not a constant-time arbitrary graph simulator.

Calling once or many times should give equivalent economic results subject to decimal rounding. Constant and simple two-stage examples in the tests match exactly. Higher-degree polynomial division may be inexact; thirty deterministic irregular partitions of a branched cubic case are checked at relative tolerance `1e-45` (absolute `1e-45` for magnitudes below one). This is a regression tolerance, not a universal error bound for arbitrarily long runs. Revision counts intentionally differ with the number of successful transitions.

Time is nonnegative safe-integer milliseconds. Backward time returns `TIME_REVERSED`. An advance to the same timestamp is a no-op without a revision increment. An action at timestamp T first integrates the old rules to T, then buys/equips/acquires at T. The next interval sees its new modifiers. Equal-time actions run in caller order. Newly acquired bonuses never apply retroactively.

The engine does not use wall time, render ticks, per-unit timers, or elapsed-time truncation. The standard mechanics still defer temporary boosts, input consumption, resource depletion, caps and discrete recipes. The [workshop and event examples](../archive/2026-10-22-before-redesign/examples/scenarios/README.md) implement specific boundary semantics as custom simulators; they do not make arbitrary recipe graphs or expiry rules standard framework features.

`integrateProduction(state, definition, targetTime, outputMultiplier?)` exposes the same solver for a single interval with constant modifiers. It mutates the isolated draft's resources/holdings, leaves `state.time` unchanged, and defaults to standard upgrade/equipment modifiers. A coordinating system must select every boundary and provide each segment's start time. The event uses an interval view sharing draft resource/producer objects while retaining the engine's original timestamp for other systems. Do not register both default continuous production and a replacement production coordinator: that would double production.

The loot example injects a pure indexed random sequence, persisting its identity, cursor, rolled results and next deadline. Tests establish partition-independent draws for that schedule. The engine does not claim that arbitrary random handlers or mutable external RNGs share those semantics.


## Astronomical scales and exponential examples

`Quantity.log10()` computes a decimal logarithm for positive inputs and rejects zero/negative values; `floor()` rounds toward negative infinity. Both retain the private decimal arithmetic policy and return immutable quantities. They support logarithmic integer prestige rewards without converting economic values to native numbers.

The [antimatter mini-game](../archive/2026-10-22-before-redesign/examples/scenarios/src/antimatter/README.md) buys an eighth dimension from ten starting antimatter and reaches approximately `4.1657142857e12009` after sixty seconds, using the existing eight-link integrator. The [singularity](../archive/2026-10-22-before-redesign/examples/scenarios/src/singularity/README.md) starts with one mass and reaches `1e20000` with an example-owned exponential closed form. It does not enable cycles in standard production. Astronomical generated holdings, purchases, logarithmic resets and local save resumption are exercised, not merely parsing a huge literal.

Stress tests cover exponents 10,001 / 50,000 / 500,000 / 999,990 / 999,999,990, production and save/load at exponent 1,000,000,000, analytical chains up to degree 32, irregular intervals, paid modifier boundaries and atomic overflow. A geometric pricing bug near the range limit was fixed: unused final powers no longer overflow an otherwise representable quote. The algorithm remains logarithmic in purchase batch size.

These are bounded decimal big numbers, not unlimited precision or layered exponentials: adding one to `1e10000` still loses the one, and `1e1000001` still rejects. Finite arithmetic intermediates must remain within the supported range. Partition checks at `1e-45` provide regression evidence, not a universal guarantee for every game or duration.

The [hybrid example](../archive/2026-10-22-before-redesign/examples/scenarios/src/hybrid/README.md) combines continuous ore supply, depletion by reserved batches, discrete jobs, boost expiry, equipment-derived storage capacity and coordinated reset. It explicitly finds affordability boundaries and rejects occupied-capacity reduction. Its coordinator is specialized to monotonic supply and one station; no generic coupled/nonlinear scheduler is added to the framework.

## Logical timelines and persisted randomness

The core exports `createTimeline`, `schedule`, `advanceTimeline` and `validateTimeline`. A timeline stores logical time, a pause flag and sequence-ordered JSON deadlines. It does not modify `StateIdentity.time`: that remains the runtime timestamp. Feed a coordinating system the observed elapsed delta, then let a handler pause its logical timeline at a decision. Waiting/overshoot is discarded; unpausing does not replay a backlog. All mechanics that must share that pause or boundary ordering belong in the same coordinator. Other registered systems still advance normally. Equal deadlines execute in insertion order. A per-call event budget detects zero-time loops; use these mutating helpers on an engine draft to obtain transaction rollback. Payload validation remains the domain codec's responsibility.

`seedRandom`, `parseRandom`, `nextRandom`, `randomChance`, `randomInteger` and `weightedRandom` operate on versioned JSON state, rather than external mutable closures. Stream cursors therefore roll back together with a failed action or system. The generator is a finite 32-bit game PRNG, not cryptographic or authoritative randomness. Zero/one chance checks consume a draw; invalid helper parameters do not. Persist the algorithm, seed and cursor and keep draw order part of your rules version.

The [life example](../archive/2026-10-22-before-redesign/examples/scenarios/src/life/README.md) implements both primitives in a complete playable domain; its [architecture critique](life-architecture-review.md) explains the concrete problems, solutions and limits. The earlier loot example retains its specialized injected stream and existing rules.
