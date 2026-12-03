import { DomainError, ValidationError } from './errors.js';

/** Replayable game randomness, not a source of secrets or server authority. */
export interface RandomState {
  algorithm: 'mulberry32-v1';
  seed: number;
  cursor: number;
}
const UINT32_SIZE = 0x1_0000_0000;

export function parseRandom(input: unknown): RandomState {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('random', 'expected random state');
  const r = input as Record<string, unknown>;
  if (Object.keys(r).length !== 3 || r['algorithm'] !== 'mulberry32-v1'
    || !Number.isInteger(r['seed']) || (r['seed'] as number) < 0 || (r['seed'] as number) >= UINT32_SIZE
    || !Number.isInteger(r['cursor']) || (r['cursor'] as number) < 0 || (r['cursor'] as number) > UINT32_SIZE) {
    throw new ValidationError('random', 'unsupported algorithm, seed or cursor');
  }
  return { algorithm: 'mulberry32-v1', seed: r['seed'] as number, cursor: r['cursor'] as number };
}

/** FNV-1a over UTF-16 code units; its exact mapping is part of this version's contract. */
export function seedRandom(seed: string): RandomState {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193);
  return { algorithm: 'mulberry32-v1', seed: hash >>> 0, cursor: 0 };
}

/** One indexed draw in [0, 1). No mutable closure survives outside the transaction. */
export function nextRandom(state: RandomState): number {
  parseRandom(state);
  if (state.cursor === UINT32_SIZE) throw new DomainError('RANDOM_EXHAUSTED', 'Random stream exhausted');
  const value = (state.seed + Math.imul(state.cursor + 1, 0x6d2b79f5)) | 0;
  let t = Math.imul(value ^ value >>> 15, 1 | value);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  state.cursor++;
  return ((t ^ t >>> 14) >>> 0) / UINT32_SIZE;
}

/** Even probabilities zero and one consume one draw, making call order explicit. */
export function randomChance(state: RandomState, probability: number): boolean {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new ValidationError('random.probability', 'expected probability in [0, 1]');
  return nextRandom(state) < probability;
}

export function randomInteger(state: RandomState, minimum: number, maximum: number): number {
  const width = maximum - minimum + 1;
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || width < 1 || width > UINT32_SIZE) throw new ValidationError('random.range', 'expected ordered safe integers with width at most 2^32');
  return minimum + Math.floor(nextRandom(state) * width);
}

export function weightedRandom<T>(state: RandomState, entries: readonly { readonly value: T; readonly weight: number }[]): T {
  let total = 0;
  for (const entry of entries) {
    if (!Number.isFinite(entry.weight) || entry.weight < 0) throw new ValidationError('random.weight', 'expected finite nonnegative weight');
    total += entry.weight;
  }
  if (!Number.isFinite(total) || total <= 0) throw new ValidationError('random.weights', 'expected finite positive total');
  let roll = nextRandom(state) * total;
  let last: T | undefined;
  for (const entry of entries) {
    if (entry.weight === 0) continue;
    last = entry.value;
    if (roll < entry.weight) return entry.value;
    roll -= entry.weight;
  }
  // Rounding at a cumulative boundary must never select a zero-weight entry.
  return last as T;
}
