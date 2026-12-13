import { BOX_INTERVAL_DAYS, MAX_BOX, review } from './leitner.js';

describe('leitner review', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const days = (d: Date) => (d.getTime() - now.getTime()) / 86_400_000;

  it('moves a known card up one box', () => {
    const r = review(0, true, now);
    expect(r.box).toBe(1);
    expect(days(r.dueAt)).toBe(BOX_INTERVAL_DAYS[1]);
  });

  it('caps at the top box', () => {
    const r = review(MAX_BOX, true, now);
    expect(r.box).toBe(MAX_BOX);
    expect(days(r.dueAt)).toBe(30);
  });

  it('resets an unknown card to box 0, due in minutes', () => {
    const r = review(4, false, now);
    expect(r.box).toBe(0);
    expect(r.dueAt.getTime() - now.getTime()).toBe(5 * 60 * 1000);
  });
});
