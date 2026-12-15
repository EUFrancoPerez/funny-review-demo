import { z } from 'zod';
import type { Db } from '../db/query';
import type { Logger } from '../lib/logger';
import type { OrderRepository } from '../orders/orderRepository';
import type { InvoiceRepository } from '../subscriptions/invoiceRepository';
import { renewalRetryAt } from '../subscriptions/model';
import type { SubscriptionRepository } from '../subscriptions/subscriptionRepository';

export const ProviderEventSchema = z.object({
  id: z.string(),
  type: z.enum(['payment_succeeded', 'payment_failed']),
  created: z.number().int(),
  data: z.object({
    chargeId: z.string(),
    amountCents: z.number().int(),
    failureCode: z.string().optional(),
    metadata: z.record(z.string()).default({}),
  }),
});

export type ProviderEvent = z.infer<typeof ProviderEventSchema>;
export type EventOutcome = 'applied' | 'duplicate' | 'ignored';

export interface ProviderEventDeps {
  orders: OrderRepository;
  invoices: InvoiceRepository;
  subscriptions: SubscriptionRepository;
  transaction: <T>(fn: (tx: Db) => Promise<T>) => Promise<T>;
  logger: Logger;
}

/**
 * Applies a PayBridge payment event. Charges carry `orderId` (one-off checkout) or
 * `invoiceId` (subscription renewal) in their metadata; anything else is ignored.
 * Handlers are idempotent because PayBridge delivers at least once.
 */
export async function handleProviderEvent(deps: ProviderEventDeps, event: ProviderEvent): Promise<EventOutcome> {
  const { orderId, invoiceId } = event.data.metadata;
  const log = deps.logger.child({ eventId: event.id, eventType: event.type, chargeId: event.data.chargeId });

  if (orderId) {
    if (event.type === 'payment_succeeded') {
      await deps.orders.markPaid(orderId, event.data.chargeId);
    } else {
      await deps.orders.markPaymentFailed(orderId);
    }
    log.info('webhooks.order_updated', { orderId });
    return 'applied';
  }

  if (!invoiceId) return 'ignored';

  const invoice = await deps.invoices.get(invoiceId);
  if (!invoice) {
    log.warn('webhooks.unknown_invoice', { invoiceId });
    return 'ignored';
  }
  if (invoice.status === 'paid' || (event.type === 'payment_failed' && invoice.status === 'failed')) {
    return 'duplicate';
  }

  const occurredAt = new Date(event.created * 1000);

  if (event.type === 'payment_succeeded') {
    await deps.transaction(async (tx) => {
      await deps.invoices.markPaid(invoice.id, event.data.chargeId, occurredAt, tx);
      await deps.subscriptions.advancePeriod(invoice.subscriptionId, { start: invoice.periodStart, end: invoice.periodEnd }, tx);
    });
    log.info('webhooks.invoice_paid', { invoiceId });
    return 'applied';
  }

  const subscription = await deps.subscriptions.get(invoice.subscriptionId);
  const failures = (subscription?.failedRenewalCount ?? 0) + 1;
  await deps.transaction(async (tx) => {
    await deps.invoices.markFailed(invoice.id, tx);
    await deps.subscriptions.recordFailedRenewal(invoice.subscriptionId, renewalRetryAt(failures, occurredAt), tx);
  });
  log.warn('webhooks.invoice_failed', { invoiceId, failures, failureCode: event.data.failureCode });
  return 'applied';
}
