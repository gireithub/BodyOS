import { describe, expect, it } from 'vitest';
import {
  compareClock,
  nextHlc,
  observeHlc,
  SEED_UPDATED_AT,
  SEED_UPDATED_BY,
} from '../clock';

describe('HLC-lite clock', () => {
  it('is strictly monotonic even when system clock moves backward', () => {
    const t1 = nextHlc(1_700_000_000_000);
    const t2 = nextHlc(1_699_999_999_000, t1);
    expect(Date.parse(t2)).toBe(Date.parse(t1) + 1);
  });

  it('observeHlc ignores seed timestamp and advances on newer remote timestamp', () => {
    expect(observeHlc(SEED_UPDATED_AT, undefined)).toBeUndefined();
    const t1 = '2026-12-09T10:00:00.000Z';
    const t2 = '2026-12-09T10:05:00.000Z';
    expect(observeHlc(t1, undefined)).toBe(t1);
    expect(observeHlc(t2, t1)).toBe(t2);
    expect(observeHlc(t1, t2)).toBe(t2);
  });

  it('breaks same-millisecond ties deterministically by updatedBy and always loses seed to real edit', () => {
    const seed = { updatedAt: SEED_UPDATED_AT, updatedBy: SEED_UPDATED_BY };
    const real = { updatedAt: '2026-12-09T01:00:00.000Z', updatedBy: 'dev-a' };
    expect(compareClock(real, seed)).toBeGreaterThan(0);

    const a = { updatedAt: '2026-12-09T01:00:00.000Z', updatedBy: 'dev-a' };
    const b = { updatedAt: '2026-12-09T01:00:00.000Z', updatedBy: 'dev-b' };
    expect(compareClock(b, a)).toBeGreaterThan(0);
    expect(compareClock(a, a)).toBe(0);
  });
});
