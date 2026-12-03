import { ValidationError } from '@incrementa/core';
import type { Clock } from './index.js';

/** Wall-clock regressions temporarily produce no elapsed time; saved time never moves backwards. */
export function observedTime(clock: Clock, previous = 0): number {
  const now = clock.now();
  if (!Number.isSafeInteger(now) || now < 0) throw new ValidationError('time', 'expected nonnegative safe integer milliseconds');
  return Math.max(previous, now);
}
