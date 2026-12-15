import { percentOf } from '../lib/money';

interface CouponBase {
  code: string;
  /** Number of billing cycles the coupon applies to; null = forever. */
  durationCycles: number | null;
}

export type Coupon =
  | (CouponBase & { kind: 'percent'; percentOff: number })
  | (CouponBase & { kind: 'amount'; amountOffCents: number });

const COUPONS: Record<string, Coupon> = {
  FIRSTBREW: { code: 'FIRSTBREW', kind: 'percent', percentOff: 50, durationCycles: 1 },
  WELCOME5: { code: 'WELCOME5', kind: 'amount', amountOffCents: 500, durationCycles: 2 },
  BARISTA10: { code: 'BARISTA10', kind: 'percent', percentOff: 10, durationCycles: null },
};

export function findCoupon(code: string | null | undefined): Coupon | null {
  if (!code) return null;
  return COUPONS[code.trim().toUpperCase()] ?? null;
}

export function isCouponActive(coupon: Coupon, cycleNumber: number): boolean {
  return coupon.durationCycles === null || cycleNumber <= coupon.durationCycles;
}

/** Discount in cents for `amountCents`, never more than the amount itself. */
export function couponDiscount(coupon: Coupon, amountCents: number): number {
  const discount = coupon.kind === 'percent' ? percentOf(amountCents, coupon.percentOff) : coupon.amountOffCents;
  return Math.min(discount, amountCents);
}
