import { getPlan, nextPeriodEnd } from '../billing/plans';
import { priceSubscription } from '../billing/pricing';
import type { CatalogRepository } from '../catalog/catalogRepository';
import type { Db } from '../db/query';
import type { Mailer } from '../email/mailer';
import { renderPaymentFailed } from '../email/templates/paymentFailed';
import { renderReceipt } from '../email/templates/receipt';
import type { Logger } from '../lib/logger';
import { chargeWithRetry, ChargeRetriesExhaustedError } from '../payments/chargeWithRetry';
import { CardDeclinedError, type PaymentProvider } from '../payments/provider';
import type { InvoiceRepository } from '../subscriptions/invoiceRepository';
import { renewalRetryAt, type Subscription } from '../subscriptions/model';
import type { SubscriptionRepository } from '../subscriptions/subscriptionRepository';

export interface RenewalDeps {
  subscriptions: SubscriptionRepository;
  invoices: InvoiceRepository;
  catalog: CatalogRepository;
  payments: PaymentProvider;
  mailer: Mailer;
  transaction: <T>(fn: (tx: Db) => Promise<T>) => Promise<T>;
  logger: Logger;
  publicUrl: string;
}

export type RenewalOutcome = 'renewed' | 'pending' | 'failed';
export type RenewalSummary = Record<RenewalOutcome | 'errored', number>;

const BATCH_SIZE = 50;

/** Bills every subscription whose next renewal is due. Runs every few minutes from server.ts. */
export async function renewSubscriptions(deps: RenewalDeps, now: Date = new Date()): Promise<RenewalSummary> {
  const summary: RenewalSummary = { renewed: 0, pending: 0, failed: 0, errored: 0 };
  const due = await deps.subscriptions.findDue(now, BATCH_SIZE);

  for (const subscription of due) {
    try {
      summary[await renewSubscription(deps, subscription, now)] += 1;
    } catch (err) {
      summary.errored += 1;
      const message = err instanceof Error ? err.message : String(err);
      deps.logger.error('renewals.error', { subscriptionId: subscription.id, message });
    }
  }

  if (due.length > 0) deps.logger.info('renewals.batch_complete', { due: due.length, ...summary });
  return summary;
}

export async function renewSubscription(deps: RenewalDeps, subscription: Subscription, now: Date): Promise<RenewalOutcome> {
  const plan = getPlan(subscription.planId);
  const product = await deps.catalog.getProduct(subscription.productId);
  if (!product) throw new Error(`Product ${subscription.productId} not found`);

  const periodStart = subscription.nextRenewalAt ?? now;
  const periodEnd = nextPeriodEnd(plan, periodStart);
  const cycleNumber = (await deps.invoices.countPaid(subscription.id)) + 1;
  const { bagsPerDelivery, couponCode } = subscription;
  const price = priceSubscription({ plan, product, bagsPerDelivery, couponCode, cycleNumber });

  const invoice = await deps.invoices.openForPeriod({
    subscriptionId: subscription.id,
    periodStart,
    periodEnd,
    subtotalCents: price.subtotalCents,
    discountCents: price.planDiscountCents + price.couponDiscountCents,
    shippingCents: price.shippingCents,
    prorationCents: subscription.pendingProrationCents,
    totalCents: Math.max(price.totalCents + subscription.pendingProrationCents, 0),
  });

  const log = deps.logger.child({ subscriptionId: subscription.id, invoiceId: invoice.id });
  const manageUrl = `${deps.publicUrl}/#/subscription/${subscription.id}`;

  try {
    const charge = await chargeWithRetry(
      deps.payments,
      {
        amountCents: invoice.totalCents,
        currency: invoice.currency,
        paymentMethodId: subscription.paymentMethodId,
        description: `Brewly ${plan.name} subscription: ${product.name}`,
        metadata: { subscriptionId: subscription.id, invoiceId: invoice.id },
      },
      { idempotencyKey: `invoice_${invoice.id}_${invoice.attemptCount}`, logger: log },
    );

    if (charge.status === 'pending') {
      // Settles asynchronously; the payment_succeeded/failed webhook finishes the renewal.
      await deps.invoices.attachCharge(invoice.id, charge.id);
      await deps.subscriptions.update(subscription.id, { nextRenewalAt: null });
      log.info('renewals.pending', { chargeId: charge.id });
      return 'pending';
    }

    await deps.transaction(async (tx) => {
      await deps.invoices.markPaid(invoice.id, charge.id, now, tx);
      await deps.subscriptions.advancePeriod(subscription.id, { start: periodStart, end: periodEnd }, tx);
    });
    await deps.mailer.send(
      renderReceipt({ subscription, invoice: { ...invoice, chargeId: charge.id }, plan, product, nextDelivery: periodEnd, manageUrl }),
    );
    log.info('renewals.renewed', { chargeId: charge.id, totalCents: invoice.totalCents });
    return 'renewed';
  } catch (err) {
    if (!(err instanceof CardDeclinedError || err instanceof ChargeRetriesExhaustedError)) throw err;

    const failures = subscription.failedRenewalCount + 1;
    const retryAt = renewalRetryAt(failures, now);
    await deps.transaction(async (tx) => {
      await deps.invoices.markFailed(invoice.id, tx);
      await deps.subscriptions.recordFailedRenewal(subscription.id, retryAt, tx);
    });
    await deps.mailer.send(renderPaymentFailed({ subscription, invoice, plan, retryAt, manageUrl }));
    log.warn('renewals.failed', { failures, retryAt: retryAt?.toISOString() ?? null, reason: err.message });
    return 'failed';
  }
}
