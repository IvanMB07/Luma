import { describe, expect, it } from 'vitest';
import { getActiveReviewDateKey } from './review-date';

describe('getActiveReviewDateKey', () => {
  it('uses the previous review date immediately before 06:00 in winter', () => {
    expect(getActiveReviewDateKey(new Date('2026-12-06T04:59:59.000Z'))).toBe('2026-12-05');
  });

  it('uses the current review date from 06:00 in winter', () => {
    expect(getActiveReviewDateKey(new Date('2026-12-06T05:00:00.000Z'))).toBe('2026-12-06');
  });

  it('uses the previous review date immediately before 06:00 in summer', () => {
    expect(getActiveReviewDateKey(new Date('2026-07-06T03:59:59.000Z'))).toBe('2026-07-05');
  });

  it('uses the current review date from 06:00 in summer', () => {
    expect(getActiveReviewDateKey(new Date('2026-07-06T04:00:00.000Z'))).toBe('2026-07-06');
  });

  it('keeps the cutoff correct across the spring daylight-saving transition', () => {
    expect(getActiveReviewDateKey(new Date('2026-03-29T03:59:59.000Z'))).toBe('2026-03-28');
    expect(getActiveReviewDateKey(new Date('2026-03-29T04:00:00.000Z'))).toBe('2026-03-29');
  });

  it('keeps the cutoff correct across the autumn daylight-saving transition', () => {
    expect(getActiveReviewDateKey(new Date('2026-10-25T04:59:59.000Z'))).toBe('2026-10-24');
    expect(getActiveReviewDateKey(new Date('2026-10-25T05:00:00.000Z'))).toBe('2026-10-25');
  });

  it('handles month and year boundaries when moving to the previous review date', () => {
    expect(getActiveReviewDateKey(new Date('2027-01-01T04:59:59.000Z'))).toBe('2026-12-31');
  });

  it('keeps the logical day for 23:59, 00:30, 05:59 and 06:00 in Madrid', () => {
    // Madrid in December is UTC+1.
    expect(getActiveReviewDateKey(new Date('2026-12-29T22:59:00.000Z'))).toBe('2026-12-29');
    expect(getActiveReviewDateKey(new Date('2026-12-29T23:30:00.000Z'))).toBe('2026-12-29');
    expect(getActiveReviewDateKey(new Date('2026-12-30T04:59:00.000Z'))).toBe('2026-12-29');
    expect(getActiveReviewDateKey(new Date('2026-12-30T05:00:00.000Z'))).toBe('2026-12-30');
  });
});
