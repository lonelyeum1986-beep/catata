import { describe, expect, it } from 'vitest';
import { mondayOfWeek, toISODate, weekRangeLabel } from '../dates';

describe('dates', () => {
  it('finds the Monday of the current week', () => {
    // Sunday 13 Dec 2026 belongs to the week starting Monday 7 Dec 2026.
    expect(toISODate(mondayOfWeek(new Date(2026, 11, 13)))).toBe('2026-12-07');
    // Monday itself stays put.
    expect(toISODate(mondayOfWeek(new Date(2026, 11, 7)))).toBe('2026-12-07');
  });

  it('labels weeks spanning two months', () => {
    expect(weekRangeLabel(new Date(2026, 10, 30))).toBe('30 Nov – 6 December 2026');
    expect(weekRangeLabel(new Date(2026, 11, 7))).toBe('7 – 13 December 2026');
  });
});
