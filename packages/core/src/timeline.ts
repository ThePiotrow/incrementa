import { DomainError, ValidationError } from './errors.js';

export interface ScheduledEntry<T> { at: number; sequence: number; value: T }
/** Logical game time, independent of the host engine's observed timestamp. */
export interface TimelineState<T> {
  time: number;
  paused: boolean;
  nextSequence: number;
  queue: ScheduledEntry<T>[];
}
const validTime = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
const compare = <T>(a: ScheduledEntry<T>, b: ScheduledEntry<T>): number => a.at - b.at || a.sequence - b.sequence;

export function createTimeline<T>(): TimelineState<T> {
  return { time: 0, paused: false, nextSequence: 0, queue: [] };
}

/** Payload shape is owned by the game's state codec. This checks chronology/identity. */
export function validateTimeline<T>(timeline: TimelineState<T>): void {
  if (!validTime(timeline.time) || typeof timeline.paused !== 'boolean' || !validTime(timeline.nextSequence) || !Array.isArray(timeline.queue)) throw new ValidationError('timeline', 'invalid clock or queue');
  const seen = new Set<number>();
  for (let i = 0; i < timeline.queue.length; i++) {
    const entry = timeline.queue[i]!;
    if (!entry || !validTime(entry.at) || entry.at < timeline.time || !validTime(entry.sequence)
      || entry.sequence >= timeline.nextSequence || seen.has(entry.sequence)
      || (i > 0 && compare(timeline.queue[i - 1]!, entry) >= 0)) throw new ValidationError('timeline.queue', 'invalid, duplicate or unordered deadline');
    seen.add(entry.sequence);
  }
}

/** Equal deadlines execute in insertion order. Scheduling at the current time is allowed. */
export function schedule<T>(timeline: TimelineState<T>, at: number, value: T): number {
  if (!validTime(at) || at < timeline.time) throw new ValidationError('timeline.deadline', 'cannot schedule in the past');
  if (!validTime(timeline.nextSequence) || timeline.nextSequence === Number.MAX_SAFE_INTEGER) throw new ValidationError('timeline.sequence', 'sequence exhausted');
  const sequence = timeline.nextSequence++;
  timeline.queue.push({ at, sequence, value });
  timeline.queue.sort(compare);
  return sequence;
}

/** Mutates a transaction draft. Callback may schedule entries or set paused=true.
 * Paused elapsed time is discarded, never accumulated for a later catch-up.
 * All mutually dependent mechanics must advance through this same coordinator.
 */
export function advanceTimeline<T>(timeline: TimelineState<T>, elapsed: number, handle: (entry: Readonly<ScheduledEntry<T>>) => void, maxEvents = 10_000): number {
  validateTimeline(timeline);
  if (!validTime(elapsed) || !Number.isSafeInteger(maxEvents) || maxEvents < 1) throw new ValidationError('timeline.advance', 'invalid elapsed time or event budget');
  if (timeline.paused) return 0;
  const target = timeline.time + elapsed;
  if (!validTime(target)) throw new ValidationError('timeline.time', 'time overflow');
  let count = 0;
  while (!timeline.paused && timeline.queue.length && timeline.queue[0]!.at <= target) {
    if (count === maxEvents) throw new DomainError('TIMELINE_LIMIT', 'Timeline event budget exceeded');
    const entry = timeline.queue.shift()!;
    timeline.time = entry.at;
    handle(entry);
    if (timeline.time !== entry.at) throw new ValidationError('timeline.time', 'handlers must not change logical time');
    count++;
  }
  if (!timeline.paused) timeline.time = target;
  validateTimeline(timeline);
  return count;
}
