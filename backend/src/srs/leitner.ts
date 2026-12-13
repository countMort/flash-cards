/**
 * Simple Leitner-box spaced repetition.
 * Each card sits in a box 0..5. Knowing a card moves it up one box and
 * schedules it further out; not knowing it sends it back to box 0.
 */
export const MAX_BOX = 5;

/** Days until the next review, indexed by box. */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
/** A card you didn't know comes back after a few minutes. */
const RELEARN_MS = 5 * 60 * 1000;

export interface ReviewResult {
  box: number;
  dueAt: Date;
}

export function review(
  currentBox: number,
  known: boolean,
  now: Date = new Date(),
): ReviewResult {
  if (!known) {
    return { box: 0, dueAt: new Date(now.getTime() + RELEARN_MS) };
  }
  const box = Math.min(currentBox + 1, MAX_BOX);
  return { box, dueAt: new Date(now.getTime() + BOX_INTERVAL_DAYS[box] * DAY_MS) };
}
