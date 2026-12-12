import { findCoupon } from '../billing/coupons';
import { getPlan, type PlanId } from '../billing/plans';
import { priceSubscription } from '../billing/pricing';
import { prorate } from '../billing/proration';
import type { CatalogRepository, Product } from '../catalog/catalogRepository';
import { HttpError, NotFoundError } from '../lib/errors';
import type { InvoiceRepository } from './invoiceRepository';
import type { Subscription, SubscriptionInvoice, SubscriptionStatus } from './model';
import type { SubscriptionRepository } from './subscriptionRepository';

export interface SubscriptionServiceDeps {
  subscriptions: SubscriptionRepository;
  invoices: InvoiceRepository;
  catalog: CatalogRepository;
  couponsEnabled: boolean;
  now?: () => Date;
}

export type CreateSubscriptionInput = Pick<
  Subscription,
  'email' | 'planId' | 'productId' | 'grind' | 'bagsPerDelivery' | 'paymentMethodId' | 'shippingAddress'
> & { couponCode?: string };

export type SubscriptionChange = Partial<Pick<Subscription, 'planId' | 'bagsPerDelivery' | 'grind'>>;

export function createSubscriptionService(deps: SubscriptionServiceDeps) {
  const now = deps.now ?? (() => new Date());

  async function load(id: string): Promise<Subscription> {
    const subscription = await deps.subscriptions.get(id);
    if (!subscription) throw new NotFoundError('Subscription');
    return subscription;
  }

  function assertStatus(subscription: Subscription, allowed: SubscriptionStatus[], action: string): void {
    if (!allowed.includes(subscription.status)) {
      throw new HttpError(409, `Cannot ${action} a ${subscription.status} subscription`, 'invalid_state');
    }
  }

  const deliveryPrice = (product: Product, planId: PlanId, bags: number) =>
    priceSubscription({ plan: getPlan(planId), product, bagsPerDelivery: bags }).totalCents;

  return {
    get: load,

    async create(input: CreateSubscriptionInput): Promise<Subscription> {
      const product = await deps.catalog.getProduct(input.productId);
      if (!product?.inStock) {
        throw new HttpError(409, 'That coffee is not available for subscriptions right now', 'out_of_stock');
      }

      let couponCode: string | null = null;
      if (input.couponCode) {
        const coupon = deps.couponsEnabled ? findCoupon(input.couponCode) : null;
        if (!coupon) throw new HttpError(400, `Coupon ${input.couponCode} is not valid`, 'invalid_coupon');
        couponCode = coupon.code;
      }

      // No period has been paid for yet: the renewal job bills the first delivery on its next run.
      const start = now();
      return deps.subscriptions.create({ ...input, couponCode, currentPeriodStart: start, currentPeriodEnd: start, nextRenewalAt: start });
    },

    async pause(id: string): Promise<Subscription> {
      assertStatus(await load(id), ['active', 'past_due'], 'pause');
      return deps.subscriptions.update(id, { status: 'paused', pausedAt: now(), nextRenewalAt: null });
    },

    async resume(id: string): Promise<Subscription> {
      const subscription = await load(id);
      assertStatus(subscription, ['paused'], 'resume');
      const at = now();
      const nextRenewalAt = subscription.currentPeriodEnd > at ? subscription.currentPeriodEnd : at;
      return deps.subscriptions.update(id, { status: 'active', pausedAt: null, nextRenewalAt });
    },

    async cancel(id: string): Promise<Subscription> {
      assertStatus(await load(id), ['active', 'paused', 'past_due'], 'cancel');
      return deps.subscriptions.update(id, { status: 'cancelled', cancelledAt: now(), nextRenewalAt: null });
    },

    /** Plan/quantity changes apply immediately; the prorated difference lands on the next invoice. */
    async change(id: string, change: SubscriptionChange): Promise<Subscription> {
      const subscription = await load(id);
      assertStatus(subscription, ['active', 'paused'], 'change');
      const product = await deps.catalog.getProduct(subscription.productId);
      if (!product) throw new NotFoundError('Product');

      const proration = prorate({
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
        changeAt: now(),
        oldAmountCents: deliveryPrice(product, subscription.planId, subscription.bagsPerDelivery),
        newAmountCents: deliveryPrice(
          product,
          change.planId ?? subscription.planId,
          change.bagsPerDelivery ?? subscription.bagsPerDelivery,
        ),
      });

      return deps.subscriptions.update(id, {
        ...change,
        pendingProrationCents: subscription.pendingProrationCents + proration.netCents,
      });
    },

    async listInvoices(id: string): Promise<SubscriptionInvoice[]> {
      await load(id);
      return deps.invoices.listForSubscription(id);
    },
  };
}

export type SubscriptionService = ReturnType<typeof createSubscriptionService>;
