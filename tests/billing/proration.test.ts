import { describe, expect, it } from 'vitest';
import { prorate } from '../../src/billing/proration';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('prorate', () => {
  it('splits an upgrade halfway through the period', () => {
    const result = prorate({ periodStart: d('2026-12-01'), periodEnd: d('2026-12-15'), changeAt: d('2026-12-08'), oldAmountCents: 1584, newAmountCents: 3168 });
    expect(result).toEqual({ unusedFraction: 0.5, creditCents: 792, chargeCents: 1584, netCents: 792 });
  });

  it('returns a credit for a downgrade', () => {
    const result = prorate({ periodStart: d('2026-12-01'), periodEnd: d('2026-12-29'), changeAt: d('2026-12-22'), oldAmountCents: 3240, newAmountCents: 1620 });
    expect(result).toMatchObject({ unusedFraction: 0.25, netCents: -405 });
  });

  it('clamps changes outside the period', () => {
    const base = { periodStart: d('2026-12-01'), periodEnd: d('2026-12-08'), oldAmountCents: 1000, newAmountCents: 2000 };
    expect(prorate({ ...base, changeAt: d('2026-11-20') }).netCents).toBe(1000);
    expect(prorate({ ...base, changeAt: d('2026-12-20') }).netCents).toBe(0);
  });

  it('rounds each side to whole cents', () => {
    const result = prorate({ periodStart: d('2026-12-01'), periodEnd: d('2026-12-04'), changeAt: d('2026-12-02'), oldAmountCents: 1000, newAmountCents: 1500 });
    expect(result).toMatchObject({ creditCents: 667, chargeCents: 1000, netCents: 333 });
  });

  it('treats an empty period as nothing to prorate', () => {
    const now = d('2026-12-01');
    expect(prorate({ periodStart: now, periodEnd: now, changeAt: now, oldAmountCents: 1000, newAmountCents: 2000 }).netCents).toBe(0);
  });
});
