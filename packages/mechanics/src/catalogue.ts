import { allowed, createTimeline, advanceTimeline, schedule, validateTimeline, seedRandom, parseRandom, weightedRandom,
  defineAction, denied, DomainError, quantity, ValidationError } from '@incrementa/core';
import type { ActionContext, DeepReadonly, DomainEvent, RandomState } from '@incrementa/core';
import { z } from 'zod';
import { canAfford, payCosts } from './economy.js';
import { createExtendedGame } from './extension.js';
import type { ExtendedDefinition, ExtendedState, MechanicsExtension } from './extension.js';
import { amountSchema, idSchema, modifierSchema } from './model.js';
import type { GameDefinition, GameState } from './model.js';
import { standardModules } from './modules.js';
import { integrateProduction, productionModule } from './production.js';
import { activeModifiers, matchesTarget, resolveStat } from './stats.js';
import { creditResource } from './stock.js';
import { createInitialState, parseDefinition } from './validation.js';

const credit = z.strictObject({ resourceId: idSchema, amount: amountSchema });
const duration = z.number().safe().int().positive();
const counter = z.number().safe().int().nonnegative();
const jobIdInput = z.strictObject({ jobId: idSchema });
const recipeIdInput = z.strictObject({ recipeId: idSchema });
const researchIdInput = z.strictObject({ researchId: idSchema });
const tableIdInput = z.strictObject({ tableId: idSchema });
const noInput = z.strictObject({});
const option = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('resource'), weight: z.number().nonnegative().finite(), resourceId: idSchema, amount: amountSchema }),
  z.strictObject({ type: z.literal('collectible'), weight: z.number().nonnegative().finite(), collectibleId: idSchema }),
]);

export const catalogueSchema = z.strictObject({
  seed: z.string().max(128).default('incrementa'),
  maxJobs: z.number().int().min(1).max(1000).default(1),
  recipes: z.array(z.strictObject({ id: idSchema, durationMs: duration, costs: z.array(credit), outputs: z.array(credit).min(1) })).default([]),
  loot: z.array(z.strictObject({ id: idSchema, costs: z.array(credit), choices: z.array(option).min(1) })).default([]),
  research: z.array(z.strictObject({ id: idSchema, levels: z.array(z.strictObject({ costs: z.array(credit), modifiers: z.array(modifierSchema).default([]) })).min(1) })).default([]),
  autobuyers: z.array(z.strictObject({
    id: idSchema, producerId: idSchema, firstAttemptAtMs: duration, intervalMs: duration,
    maxAttempts: z.number().int().min(1).max(500), quantity: z.number().int().min(1).max(1_000_000).default(1),
  })).max(16).default([]),
  seasons: z.array(z.strictObject({
    id: idSchema, startAtMs: counter, endAtMs: duration, modifiers: z.array(modifierSchema),
  })).max(64).default([]),
  prestige: z.strictObject({
    requirement: credit.extend({ amount: amountSchema.refine(value => quantity(value).compare('0') > 0) }),
    reward: credit.extend({ amount: amountSchema.refine(value => quantity(value).compare('0') > 0) }),
  }).optional(),
});
export type CatalogueContent = z.input<typeof catalogueSchema>;
type Rules = z.output<typeof catalogueSchema>;
const factsSchema = z.strictObject({
  clock: z.strictObject({ time: counter, paused: z.literal(false), nextSequence: counter,
    queue: z.array(z.strictObject({ at: counter, sequence: counter, value: idSchema })) }),
  jobs: z.array(z.strictObject({ id: idSchema, recipeId: idSchema, status: z.enum(['running', 'blocked']) })),
  epoch: counter,
  autobuyers: z.record(idSchema, counter),
  nextJob: counter,
  random: z.unknown(),
  nextItem: counter,
  research: z.record(idSchema, counter),
  prestige: counter,
});
type Facts = Omit<z.output<typeof factsSchema>, 'random'> & { random: RandomState; clock: z.output<typeof factsSchema>['clock'] };
export type CatalogueState = ExtendedState<Facts>;
export type CatalogueDefinition = ExtendedDefinition<Rules>;

export interface CatalogueActions {
  'recipe.start': z.input<typeof recipeIdInput>;
  'recipe.claim': z.input<typeof jobIdInput>;
  'loot.open': z.input<typeof tableIdInput>;
  'research.levelUp': z.input<typeof researchIdInput>;
  'prestige.perform': z.input<typeof noInput>;
}

function fail(path: string, message: string): never { throw new ValidationError(`catalogue.${path}`, message); }
function unique(ids: readonly string[], label: string) {
  if (new Set(ids).size !== ids.length) fail(label, 'duplicate identifier');
}
function parseRules(input: unknown, base: DeepReadonly<GameDefinition>): Rules {
  const d = catalogueSchema.parse(input);
  const knownResources = new Set(base.resources.map(r => r.id));
  const knownProducers = new Set(base.producers.map(p => p.id));
  const knownCollectibles = new Set(base.collectibles.map(item => item.id));
  function refs(values: readonly { readonly resourceId: string }[], label: string) {
    for (const { resourceId } of values) if (!knownResources.has(resourceId)) fail(label, `unknown resource ${resourceId}`);
  }
  for (const [kind, all] of Object.entries({ recipes: d.recipes, loot: d.loot, research: d.research, autobuyers: d.autobuyers, seasons: d.seasons })) unique(all.map(r => r.id), kind);
  for (const recipe of d.recipes) refs([...recipe.costs, ...recipe.outputs], `recipes.${recipe.id}`);
  for (const table of d.loot) {
    const total = table.choices.reduce((sum, item) => sum + item.weight, 0);
    if (!Number.isFinite(total) || total <= 0) fail(`loot.${table.id}`, 'expected a finite positive weight total');
    refs(table.costs, `loot.${table.id}`);
    for (const item of table.choices) {
      if (item.type === 'resource') refs([item], `loot.${table.id}`);
      else if (!knownCollectibles.has(item.collectibleId)) fail(`loot.${table.id}`, `unknown collectible ${item.collectibleId}`);
    }
  }
  for (const research of d.research) for (const level of research.levels) {
    refs(level.costs, `research.${research.id}`);
    for (const { target } of level.modifiers) if (target.id && !knownProducers.has(target.id)) fail(`research.${research.id}`, `unknown producer ${target.id}`);
  }
  for (const rule of d.autobuyers) {
    if (!base.producers.some(producer => producer.id === rule.producerId && producer.purchase)) fail(`autobuyers.${rule.id}`, 'requires a purchasable producer');
    if (!Number.isSafeInteger(autoOffset(rule, rule.maxAttempts - 1))) fail(`autobuyers.${rule.id}`, 'attempt window out of range');
  }
  let end = 0;
  for (const season of [...d.seasons].sort((a, b) => a.startAtMs - b.startAtMs)) {
    if (season.startAtMs < end || season.startAtMs >= season.endAtMs) fail(`seasons.${season.id}`, 'expected a positive, non-overlapping window');
    for (const { target } of season.modifiers) if (target.id && !knownProducers.has(target.id)) fail(`seasons.${season.id}`, `unknown producer ${target.id}`);
    end = season.endAtMs;
  }
  if (d.prestige) {
    refs([d.prestige.requirement, d.prestige.reward], 'prestige');
    if (d.prestige.requirement.resourceId === d.prestige.reward.resourceId) fail('prestige', 'requirement must be separate from retained reward stock');
    const initial = base.resources.find(r => r.id === d.prestige!.requirement.resourceId)!.initialAmount;
    if (quantity(initial).compare(d.prestige.requirement.amount) >= 0) fail('prestige', 'initial stock already meets the prestige threshold');
  }
  return d;
}

function readFacts(input: unknown, definition: DeepReadonly<CatalogueDefinition>, base: DeepReadonly<GameState>): Facts {
  const { random, ...facts } = factsSchema.parse(input);
  validateTimeline(facts.clock);
  if (facts.clock.time !== base.time) fail('clock', 'logical and observed time must agree in the stock catalogue');
  const { jobs, nextJob, clock, research } = facts;
  unique(jobs.map(job => job.id), 'jobs');
  if (jobs.length > definition.extension.maxJobs) fail('jobs', 'job limit exceeded');
  for (const job of jobs) {
    const index = Number(job.id.match(/^job-(0|[1-9]\d*)$/)?.[1]);
    if (!Number.isSafeInteger(index) || index >= nextJob || !definition.extension.recipes.some(r => r.id === job.recipeId)) fail('jobs', 'invalid job identity or recipe');
  }
  if (facts.epoch > clock.time) fail('clock', 'epoch cannot be in the future');
  const pending = new Map<string, number | undefined>(jobs.filter(j => j.status === 'running').map(j => [j.id, undefined]));
  const rules = definition.extension;
  if (Object.keys(facts.autobuyers).length !== rules.autobuyers.length) fail('autobuyers', 'invalid attempt record');
  for (const [index, rule] of rules.autobuyers.entries()) {
    const attempts = facts.autobuyers[rule.id];
    if (attempts === undefined || attempts > rule.maxAttempts) fail('autobuyers', 'invalid attempt count');
    const due = epochTime(facts.epoch, autoOffset(rule, Math.min(attempts, rule.maxAttempts - 1)));
    if (attempts < rule.maxAttempts) pending.set(`auto-${index}`, due);
    if (attempts > 0 && epochTime(facts.epoch, autoOffset(rule, attempts - 1)) > clock.time) fail('autobuyers', 'attempt already recorded in the future');
  }
  for (const [index, season] of rules.seasons.entries()) {
    for (const [kind, offset] of [['begin', season.startAtMs], ['end', season.endAtMs]] as const) {
      const due = epochTime(facts.epoch, offset);
      if (due > clock.time) pending.set(`season-${kind}-${index}`, due);
    }
  }
  if (clock.queue.some(entry => entry.at <= clock.time || !pending.has(entry.value)
    || (pending.get(entry.value) !== undefined && pending.get(entry.value) !== entry.at) || !pending.delete(entry.value)) || pending.size) {
    fail('clock', 'every running job, autobuyer and season boundary must have one future deadline');
  }
  if (Object.keys(research).length !== definition.extension.research.length ||
    definition.extension.research.some(r => !Object.hasOwn(research, r.id) || research[r.id]! > r.levels.length)) fail('research', 'invalid research levels');
  return { ...facts, random: parseRandom(random) };
}

function event(type: string, data: Record<string, string>): DomainEvent { return { type, data }; }
type Credit = { readonly resourceId: string; readonly amount: string };
function planCredits(definition: DeepReadonly<CatalogueDefinition>, resources: DeepReadonly<GameState['resources']>,
  outputs: readonly Credit[], requireFull = false) {
  // Stage all credits together: rejecting a second output may not partially credit the first.
  const draft = { resources: { ...resources } };
  const events = outputs.map(({ resourceId, amount }) => {
    const resource = definition.resources.find(item => item.id === resourceId)!;
    const strict = requireFull && resource.stock ? { capacity: resource.stock.capacity, overflow: 'reject' as const } : undefined;
    const result = creditResource(draft, resource, amount, strict ? { outputLimit: strict } : undefined);
    return event('stock.credited', { resourceId, ...result });
  });
  return { resources: draft.resources, events };
}
function credits(context: ActionContext<CatalogueState, CatalogueDefinition>, outputs: readonly Credit[], requireFull = false) {
  const planned = planCredits(context.definition, context.state.resources, outputs, requireFull);
  context.state.resources = planned.resources;
  return planned.events;
}
function creditsAvailable(definition: DeepReadonly<CatalogueDefinition>, resources: DeepReadonly<GameState['resources']>,
  outputs: readonly Credit[], requireFull = false) {
  try {
    planCredits(definition, resources, outputs, requireFull);
    return allowed;
  } catch (error) {
    if (error instanceof DomainError) return denied(error.code, error.message);
    throw error;
  }
}
function complete(context: ActionContext<CatalogueState, CatalogueDefinition>, jobId: string, deadline: boolean): DomainEvent[] {
  const { state, definition } = context;
  const job = state.extension.jobs.find(j => j.id === jobId)!;
  const recipe = definition.extension.recipes.find(item => item.id === job.recipeId)!;
  try {
    const events = credits(context, recipe.outputs);
    state.extension.jobs = state.extension.jobs.filter(j => j.id !== jobId);
    return [...events, event('recipe.completed', { jobId, recipeId: recipe.id, time: String(state.extension.clock.time) })];
  } catch (error) {
    if (!deadline || !(error instanceof DomainError) || error.code !== 'OUTPUT_FULL') throw error;
    job.status = 'blocked';
    return [event('recipe.blocked', { jobId, recipeId: recipe.id, time: String(state.extension.clock.time) })];
  }
}

function epochTime(epoch: number, offset: number) {
  const at = epoch + offset;
  if (!Number.isSafeInteger(at)) fail('clock', 'catalogue deadline out of range');
  return at;
}
function autoOffset(rule: DeepReadonly<Rules['autobuyers'][number]>, attempts: number) {
  return rule.firstAttemptAtMs + rule.intervalMs * attempts;
}

function catalogueModifiers(definition: DeepReadonly<CatalogueDefinition>, state: DeepReadonly<CatalogueState>, time = state.extension.clock.time) {
  const research = definition.extension.research.flatMap(item =>
    item.levels.slice(0, state.extension.research[item.id]!).flatMap((level, index) =>
      level.modifiers.map(modifier => ({ sourceId: `research:${item.id}:${index + 1}`, modifier }))));
  const sinceEpoch = time - state.extension.epoch;
  const season = definition.extension.seasons.find(item => sinceEpoch >= item.startAtMs && sinceEpoch < item.endAtMs);
  const seasonal = season?.modifiers.map(modifier => ({ sourceId: `season:${season.id}`, modifier })) ?? [];
  return [...activeModifiers(definition, state), ...research, ...seasonal];
}
export function explainCatalogueProduction(definition: DeepReadonly<CatalogueDefinition>, state: DeepReadonly<CatalogueState>, producerId: string) {
  const producer = definition.producers.find(item => item.id === producerId);
  if (!producer) fail('producer', `unknown producer ${producerId}`);
  const contributions = catalogueModifiers(definition, state).filter(c => matchesTarget(producer, c.modifier.target));
  return { base: '1', value: resolveStat('1', contributions).toString(), contributions };
}
const buyAction = productionModule.actions!.find(action => action.id === 'producer.buy')!;
function runAutobuyer(context: ActionContext<CatalogueState, CatalogueDefinition>, index: number): DomainEvent[] {
  const { state, definition } = context;
  const rule = definition.extension.autobuyers[index]!;
  // Reuse manual check/execute. Keep its writes isolated even if a purchase
  // throws after debit (e.g. the owned count loses precision at huge scale).
  const draft = { ...state, resources: { ...state.resources },
    producers: Object.fromEntries(Object.entries(state.producers).map(([id, holding]) => [id, { ...holding }])) };
  const input = { producerId: rule.producerId, quantity: rule.quantity };
  const events: DomainEvent[] = [];
  let result = 'BOUGHT';
  try {
    const check = buyAction.availability({ state: draft, definition }, input);
    if (!check.allowed) result = check.code;
    else {
      events.push(...buyAction.execute({ state: draft, definition }, input));
      state.resources = draft.resources;
      state.producers = draft.producers;
    }
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    result = error.code;
  }
  const attempt = ++state.extension.autobuyers[rule.id]!;
  events.push(event('autobuyer.attempted', { autobuyerId: rule.id, attempt: String(attempt), result, time: String(state.extension.clock.time) }));
  if (attempt < rule.maxAttempts) schedule(state.extension.clock, epochTime(state.extension.epoch, autoOffset(rule, attempt)), `auto-${index}`);
  else events.push(event('autobuyer.completed', { autobuyerId: rule.id, attempts: String(attempt), time: String(state.extension.clock.time) }));
  return events;
}
function sameTimeOrder(key: string) {
  if (key.startsWith('season-end-')) return 0;
  if (key.startsWith('season-begin-')) return 1;
  if (key.startsWith('job-')) return 2;
  return 3;
}

function tick(context: ActionContext<CatalogueState, CatalogueDefinition>, target: number): readonly DomainEvent[] {
  const { state, definition } = context;
  const clock = state.extension.clock;
  const events: DomainEvent[] = [];
  let from = clock.time;
  function production(until: number) {
    if (until <= from) return;
    const modifiers = catalogueModifiers(definition, state, from);
    integrateProduction({ ...state, time: from }, definition, until, producer => resolveStat('1',
      modifiers.filter(c => matchesTarget(producer, c.modifier.target))).toString());
    from = until;
  }
  const sameTime: string[] = [];
  advanceTimeline(clock, target - state.time, entry => {
    sameTime.push(entry.value);
    if (clock.queue[0]?.at === entry.at) return;
    production(entry.at);
    sameTime.sort((left, right) => sameTimeOrder(left) - sameTimeOrder(right)
      || (left.startsWith('auto-') && right.startsWith('auto-') ? Number(left.slice(5)) - Number(right.slice(5)) : 0));
    for (const key of sameTime.splice(0)) {
      if (key.startsWith('job-')) events.push(...complete(context, key, true));
      else if (key.startsWith('auto-')) events.push(...runAutobuyer(context, Number(key.slice(5))));
      else {
        const [,,index] = key.split('-');
        const season = definition.extension.seasons[Number(index)]!;
        events.push(event(key.startsWith('season-begin-') ? 'season.started' : 'season.ended', { seasonId: season.id, time: String(entry.at) }));
      }
    }
  });
  production(clock.time);
  return events;
}

const start = defineAction<CatalogueState, CatalogueDefinition, z.output<typeof recipeIdInput>>({
  id: 'recipe.start', input: recipeIdInput,
  check: ({ state, definition }, { recipeId }) => {
    const recipe = definition.extension.recipes.find(r => r.id === recipeId);
    if (!recipe) return denied('UNKNOWN_RECIPE', `Unknown recipe ${recipeId}`);
    if (state.extension.jobs.length >= definition.extension.maxJobs) return denied('JOB_LIMIT', 'Job limit reached');
    if (!Number.isSafeInteger(state.extension.clock.time + recipe.durationMs) || state.extension.nextJob === Number.MAX_SAFE_INTEGER) {
      return denied('JOB_LIMIT', 'Job timestamp or identifier exhausted');
    }
    return canAfford(state, recipe.costs);
  },
  run: ({ state, definition }, { recipeId }) => {
    const recipe = definition.extension.recipes.find(r => r.id === recipeId)!;
    payCosts(state, recipe.costs);
    const jobId = `job-${state.extension.nextJob++}`;
    const due = state.extension.clock.time + recipe.durationMs;
    schedule(state.extension.clock, due, jobId);
    state.extension.jobs.push({ id: jobId, recipeId, status: 'running' });
    return [event('recipe.started', { jobId, recipeId, due: String(due) })];
  },
});
const claim = defineAction<CatalogueState, CatalogueDefinition, z.output<typeof jobIdInput>>({
  id: 'recipe.claim', input: jobIdInput,
  check: ({ state, definition }, { jobId }) => {
    const job = state.extension.jobs.find(j => j.id === jobId && j.status === 'blocked');
    if (!job) return denied('JOB_NOT_BLOCKED', 'Only a blocked completed job can be claimed');
    const recipe = definition.extension.recipes.find(item => item.id === job.recipeId)!;
    return creditsAvailable(definition, state.resources, recipe.outputs);
  },
  run: (context, { jobId }) => complete(context, jobId, false),
});
const loot = defineAction<CatalogueState, CatalogueDefinition, z.output<typeof tableIdInput>>({
  id: 'loot.open', input: tableIdInput,
  check: ({ state, definition }, { tableId }) => {
    const table = definition.extension.loot.find(item => item.id === tableId);
    return table ? canAfford(state, table.costs) : denied('UNKNOWN_LOOT', `Unknown loot table ${tableId}`);
  },
  run: (context, { tableId }) => {
    const { state, definition } = context;
    const table = definition.extension.loot.find(item => item.id === tableId)!;
    payCosts(state, table.costs);
    const item = weightedRandom(state.extension.random, table.choices.map(value => ({ value, weight: value.weight })));
    if (item.type === 'resource') return [...credits(context, [item]), event('loot.opened', { tableId, resourceId: item.resourceId })];
    let instanceId: string;
    do {
      if (state.extension.nextItem === Number.MAX_SAFE_INTEGER) throw new DomainError('LOOT_LIMIT', 'Loot identifier exhausted');
      instanceId = `loot-${state.extension.nextItem++}`;
    } while (state.items.some(existing => existing.id === instanceId));
    state.items.push({ id: instanceId, definitionId: item.collectibleId });
    return [event('loot.opened', { tableId, instanceId, collectibleId: item.collectibleId })];
  },
});
const research = defineAction<CatalogueState, CatalogueDefinition, z.output<typeof researchIdInput>>({
  id: 'research.levelUp', input: researchIdInput,
  check: ({ state, definition }, { researchId }) => {
    const track = definition.extension.research.find(item => item.id === researchId);
    if (!track) return denied('UNKNOWN_RESEARCH', `Unknown research ${researchId}`);
    const level = track.levels[state.extension.research[researchId]!];
    return level ? canAfford(state, level.costs) : denied('RESEARCH_MAX_LEVEL', 'Maximum research level reached');
  },
  run: ({ state, definition }, { researchId }) => {
    const track = definition.extension.research.find(item => item.id === researchId)!;
    const old = state.extension.research[researchId]!;
    payCosts(state, track.levels[old]!.costs);
    state.extension.research[researchId] = old + 1;
    return [event('research.increased', { researchId, level: String(old + 1) })];
  },
});
const prestige = defineAction<CatalogueState, CatalogueDefinition, z.output<typeof noInput>>({
  id: 'prestige.perform', input: noInput,
  check: ({ state, definition }) => {
    const rule = definition.extension.prestige;
    if (!rule) return denied('PRESTIGE_DISABLED', 'Prestige is not configured');
    if (state.extension.jobs.length) return denied('PRESTIGE_PENDING_JOBS', 'Finish and claim pending jobs before prestige');
    if (state.extension.prestige === Number.MAX_SAFE_INTEGER) return denied('PRESTIGE_LIMIT', 'Prestige count exhausted');
    const requirement = canAfford(state, [rule.requirement]);
    return requirement.allowed ? creditsAvailable(definition, state.resources, [rule.reward], true) : requirement;
  },
  run: (context) => {
    const { state, definition } = context;
    const rule = definition.extension.prestige!;
    const reset = createInitialState(definition, state.time);
    reset.resources[rule.reward.resourceId] = state.resources[rule.reward.resourceId]!;
    state.resources = reset.resources;
    state.producers = reset.producers;
    state.acquiredNodes = reset.acquiredNodes;
    state.equipment = reset.equipment;
    for (const track of definition.extension.research) state.extension.research[track.id] = 0;
    state.extension.prestige++;
    return [...credits(context, [rule.reward], true), event('prestige.performed', { count: String(state.extension.prestige) })];
  },
});

const extension: MechanicsExtension<Rules, Facts> = {
  parseDefinition: parseRules,
  initialize: (definition, base) => {
    const epoch = base.time;
    const clock = { ...createTimeline<string>(), paused: false as const, time: epoch };
    for (const [index, rule] of definition.extension.autobuyers.entries()) {
      epochTime(epoch, autoOffset(rule, rule.maxAttempts - 1));
      schedule(clock, epochTime(epoch, rule.firstAttemptAtMs), `auto-${index}`);
    }
    for (const [index, season] of definition.extension.seasons.entries()) {
      if (season.startAtMs > 0) schedule(clock, epochTime(epoch, season.startAtMs), `season-begin-${index}`);
      schedule(clock, epochTime(epoch, season.endAtMs), `season-end-${index}`);
    }
    return {
      clock, epoch, jobs: [], nextJob: 0, autobuyers: Object.fromEntries(definition.extension.autobuyers.map(rule => [rule.id, 0])),
      random: seedRandom(definition.extension.seed), nextItem: 0, prestige: 0,
      research: Object.fromEntries(definition.extension.research.map(item => [item.id, 0])),
    };
  },
  parseState: readFacts,
  modules: [{
    id: 'catalogue', dependencies: ['economy', 'modifiers'],
    actions: [start, claim, loot, research, prestige], systems: [{ id: 'catalogue.timeline', advance: tick }],
  }],
};

/** Opt-in catalogue sharing one coordinator with standard continuous production. */
export function createCatalogueGame(content: unknown, catalogue: CatalogueContent) {
  return createExtendedGame<Rules, Facts, CatalogueActions>({
    content, extensionContent: catalogue, extension,
    standardModules: standardModules(parseDefinition(content))
      .map(module => module.id === 'production' ? { ...module, systems: [] } : module),
  });
}
