import type { PlanId } from '../billing/plans';
import type { Grind } from '../cart/cart';
import { addDays } from '../lib/dates';
import type { Currency } from '../lib/money';
import type { ShippingAddress } from '../orders/orderRepository';

export type SubscriptionStatus = 'active' | 'paused' | 'past_due' | 'cancelled';
export type InvoiceStatus = 'open' | 'paid' | 'failed' | 'void';

export interface Subscription {
  id: string;
  email: string;
  paymentMethodId: string;
  planId: PlanId;
  productId: string;
  grind: Grind;
  bagsPerDelivery: number;
  status: SubscriptionStatus;
  couponCode: string | null;
  shippingAddress: ShippingAddress;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  /** When the renewal job should next bill this subscription; null while paused or cancelled. */
  nextRenewalAt: Date | null;
  /** Net proration from plan changes, applied to the next invoice (negative = credit). */
  pendingProrationCents: number;
  failedRenewalCount: number;
  pausedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
}

export interface SubscriptionInvoice {
  id: string;
  subscriptionId: string;
  periodStart: Date;
  periodEnd: Date;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  prorationCents: number;
  totalCents: number;
  currency: Currency;
  status: InvoiceStatus;
  chargeId: string | null;
  attemptCount: number;
  paidAt: Date | null;
  createdAt: Date;
}

/** After this many consecutive failed renewals the subscription is cancelled. */
export const MAX_FAILED_RENEWALS = 3;

/** Days to wait before the next renewal attempt, by number of consecutive failures so far. */
const RENEWAL_RETRY_DAYS: Record<number, number> = { 1: 1, 2: 3 };

/** When to try again after `failures` consecutive failed renewals; null means give up. */
export function renewalRetryAt(failures: number, now: Date): Date | null {
  if (failures >= MAX_FAILED_RENEWALS) return null;
  return addDays(now, RENEWAL_RETRY_DAYS[failures] ?? 1);
}

export function isRenewable(subscription: Subscription, now: Date): boolean {
  return (
    (subscription.status === 'active' || subscription.status === 'past_due') &&
    subscription.nextRenewalAt !== null &&
    subscription.nextRenewalAt.getTime() <= now.getTime()
  );
}
