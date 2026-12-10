import { calculateShipping } from '../cart/cart';
import type { Product } from '../catalog/catalogRepository';
import { percentOf } from '../lib/money';
import { couponDiscount, findCoupon, isCouponActive } from './coupons';
import type { Plan } from './plans';

export interface SubscriptionPrice {
  subtotalCents: number;
  planDiscountCents: number;
  couponDiscountCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface PriceInput {
  plan: Plan;
  product: Pick<Product, 'priceCents'>;
  bagsPerDelivery: number;
  couponCode?: string | null;
  /** 1-based billing cycle, used to expire limited-duration coupons. */
  cycleNumber?: number;
}

/**
 * Price of one delivery. Order of operations: plan discount on the shelf price, then the
 * coupon on what is left, then shipping (free on weekly/biweekly plans).
 */
export function priceSubscription(input: PriceInput): SubscriptionPrice {
  const { plan, product, bagsPerDelivery, couponCode = null, cycleNumber = 1 } = input;
  if (!Number.isInteger(bagsPerDelivery) || bagsPerDelivery < 1) {
    throw new RangeError(`bagsPerDelivery must be a positive integer, got ${bagsPerDelivery}`);
  }

  const subtotalCents = product.priceCents * bagsPerDelivery;
  const planDiscountCents = percentOf(subtotalCents, plan.discountPercent);
  const afterPlanCents = subtotalCents - planDiscountCents;

  const coupon = findCoupon(couponCode);
  const couponDiscountCents =
    coupon && isCouponActive(coupon, cycleNumber) ? couponDiscount(coupon, afterPlanCents) : 0;

  const shippingCents = calculateShipping(afterPlanCents, { freeShipping: plan.freeShipping });

  return {
    subtotalCents,
    planDiscountCents,
    couponDiscountCents,
    shippingCents,
    totalCents: afterPlanCents - couponDiscountCents + shippingCents,
  };
}
