import { describe, it, expect } from 'vitest';
import { promotionIsActive, promotionCountdown, voucherIsVisible } from './promotionWindow';
describe('persisted promotion expiry', () => {
  const now = Date.parse('2026-12-03T08:00:00Z');
  it('ends at the exact saved deadline without resetting', () => {
    expect(promotionIsActive('2026-12-03T08:00:00Z', now)).toBe(false);
    expect(promotionCountdown('2026-12-03T08:00:00Z', now)).toBeNull();
  });
  it('counts down to saved time and not local midnight', () => {
    expect(promotionCountdown('2026-12-03T09:02:03Z', now)).toBe('01:02:03');
  });
  it('does not invent a deadline for undated discounts', () => {
    expect(promotionIsActive(null, now)).toBe(true);
    expect(promotionCountdown(null, now)).toBeNull();
  });
  it('rejects invalid dates', () => {
    expect(promotionIsActive('invalid', now)).toBe(false);
  });
});

describe('voucher publication gates', () => {
  const now = Date.parse('2026-12-03T08:00:00Z');
  it('hides future offers', () => expect(voucherIsVisible({valid_from:'2026-12-04T08:00:00Z'}, now)).toBe(false));
  it('hides exhausted offers', () => expect(voucherIsVisible({usage_limit:5,used_count:5}, now)).toBe(false));
  it('keeps a currently usable offer', () => expect(voucherIsVisible({usage_limit:5,used_count:4,valid_until:'2026-12-04T08:00:00Z'}, now)).toBe(true));
});
