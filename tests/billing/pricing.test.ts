import { describe, expect, it } from 'vitest';
import { couponDiscount, findCoupon } from '../../src/billing/coupons';
import { PLANS, type PlanId } from '../../src/billing/plans';
import { priceSubscription } from '../../src/billing/pricing';
import { FLAT_SHIPPING_CENTS } from '../../src/cart/cart';

const product = { priceCents: 1800 };
const price = (planId: PlanId, bagsPerDelivery: number, couponCode?: string, cycleNumber?: number) =>
  priceSubscription({ plan: PLANS[planId], product, bagsPerDelivery, couponCode, cycleNumber });

describe('priceSubscription', () => {
  it('applies the plan discount and free shipping on weekly plans', () => {
    expect(price('weekly', 1)).toEqual({
      subtotalCents: 1800,
      planDiscountCents: 270,
      couponDiscountCents: 0,
      shippingCents: 0,
      totalCents: 1530,
    });
  });

  it('charges shipping on monthly deliveries below the free-shipping threshold', () => {
    expect(price('monthly', 2)).toMatchObject({ planDiscountCents: 360, shippingCents: FLAT_SHIPPING_CENTS, totalCents: 3240 + FLAT_SHIPPING_CENTS });
    expect(price('monthly', 3)).toMatchObject({ shippingCents: 0, totalCents: 4860 });
  });

  it('applies a percent coupon after the plan discount, for its duration only', () => {
    expect(price('weekly', 1, 'FIRSTBREW', 1)).toMatchObject({ couponDiscountCents: 765, totalCents: 765 });
    expect(price('weekly', 1, 'FIRSTBREW', 2)).toMatchObject({ couponDiscountCents: 0, totalCents: 1530 });
  });

  it('applies an amount coupon for two cycles', () => {
    expect([1, 2, 3].map((cycle) => price('biweekly', 1, 'WELCOME5', cycle).totalCents)).toEqual([1084, 1084, 1584]);
  });

  it('normalizes coupon codes and ignores unknown ones', () => {
    expect(findCoupon('  firstbrew ')?.code).toBe('FIRSTBREW');
    expect(findCoupon('NOPE')).toBeNull();
    expect(price('weekly', 1, 'NOPE').totalCents).toBe(1530);
  });

  it('never discounts more than the amount', () => {
    expect(couponDiscount(findCoupon('WELCOME5')!, 300)).toBe(300);
  });

  it('rejects a non-positive number of bags', () => {
    expect(() => price('weekly', 0)).toThrow(RangeError);
  });
});
