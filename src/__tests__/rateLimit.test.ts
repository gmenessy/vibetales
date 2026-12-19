import { describe, it, expect, beforeEach } from 'vitest';
import { checkRateLimit, resetRateLimitBuckets } from '@/lib/rateLimit';

describe('rateLimit', () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it('allows requests up to maxRequests and blocks subsequent calls in the same window', () => {
    const now = 1_000_000;
    const r1 = checkRateLimit('client-1', 2, 60_000, now);
    const r2 = checkRateLimit('client-1', 2, 60_000, now + 1000);
    const r3 = checkRateLimit('client-1', 2, 60_000, now + 2000);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it('resets the bucket once the time window expires', () => {
    const now = 2_000_000;
    checkRateLimit('client-2', 1, 10_000, now);
    const blocked = checkRateLimit('client-2', 1, 10_000, now + 5_000);
    const allowedAgain = checkRateLimit('client-2', 1, 10_000, now + 11_000);

    expect(blocked.allowed).toBe(false);
    expect(allowedAgain.allowed).toBe(true);
  });
});
