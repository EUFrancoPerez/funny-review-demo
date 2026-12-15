import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../../src/db/query';
import { renewSubscriptions, type RenewalDeps } from '../../src/jobs/renewSubscriptions';
import { createLogger } from '../../src/lib/logger';
import type { InvoiceDraft } from '../../src/subscriptions/invoiceRepository';
import type { Subscription } from '../../src/subscriptions/model';

const now = new Date('2026-12-15T08:00:00.000Z');
const periodEnd = new Date('2026-12-29T08:00:00.000Z');
const huila = { id: 'prod_huila', name: 'Huila Las Flores', priceCents: 1800, inStock: true };

const subscription = (overrides: Partial<Subscription> = {}): Subscription => ({
  id: 'sub_1',
  email: 'ada@example.com',
  paymentMethodId: 'pm_card_visa',
  planId: 'biweekly',
  productId: huila.id,
  grind: 'filter',
  bagsPerDelivery: 2,
  status: 'active',
  couponCode: null,
  shippingAddress: { name: 'Ada Lovelace', line1: '12 Analytical Way', city: 'Portland', region: 'OR', postalCode: '97201', country: 'US' },
  currentPeriodStart: new Date('2026-12-01T08:00:00.000Z'),
  currentPeriodEnd: now,
  nextRenewalAt: now,
  pendingProrationCents: 0,
  failedRenewalCount: 0,
  pausedAt: null,
  cancelledAt: null,
  createdAt: new Date('2026-12-01T08:00:00.000Z'),
  ...overrides,
});

function setup(due: Subscription[]) {
  const subscriptions = { findDue: vi.fn().mockResolvedValue(due), advancePeriod: vi.fn(), recordFailedRenewal: vi.fn(), update: vi.fn() };
  const invoices = {
    countPaid: vi.fn().mockResolvedValue(3),
    openForPeriod: vi.fn(async (draft: InvoiceDraft) => ({ id: 'inv_1', ...draft, currency: 'USD', status: 'open', chargeId: null, attemptCount: 1 })),
    markPaid: vi.fn(),
    markFailed: vi.fn(),
    attachCharge: vi.fn(),
  };
  const payments = {
    charge: vi.fn().mockResolvedValue({ id: 'ch_renew_1', status: 'succeeded', amountCents: 3168, currency: 'USD', createdAt: now.toISOString() }),
    getCharge: vi.fn(),
  };
  const mailer = { send: vi.fn() };
  const deps = {
    subscriptions,
    invoices,
    catalog: { getProduct: vi.fn().mockResolvedValue(huila) },
    payments,
    mailer,
    transaction: async <T>(fn: (tx: Db) => Promise<T>) => fn({} as Db),
    logger: createLogger(),
    publicUrl: 'https://brewly.example',
  } as unknown as RenewalDeps;
  return { deps, subscriptions, invoices, payments, mailer };
}

describe('renewSubscriptions', () => {
  it('bills the next period, marks the invoice paid and emails a receipt', async () => {
    const { deps, subscriptions, invoices, payments, mailer } = setup([subscription()]);

    expect(await renewSubscriptions(deps, now)).toEqual({ renewed: 1, pending: 0, failed: 0, errored: 0 });

    expect(invoices.openForPeriod).toHaveBeenCalledWith(
      expect.objectContaining({ periodStart: now, periodEnd, subtotalCents: 3600, discountCents: 432, totalCents: 3168 }),
    );
    expect(payments.charge).toHaveBeenCalledTimes(1);
    expect(payments.charge).toHaveBeenCalledWith(
      expect.objectContaining({ amountCents: 3168, paymentMethodId: 'pm_card_visa', metadata: { subscriptionId: 'sub_1', invoiceId: 'inv_1' } }),
      expect.objectContaining({ idempotencyKey: 'invoice_inv_1_1' }),
    );
    expect(invoices.markPaid).toHaveBeenCalledWith('inv_1', 'ch_renew_1', now, expect.anything());
    expect(subscriptions.advancePeriod).toHaveBeenCalledWith('sub_1', { start: now, end: periodEnd }, expect.anything());
    expect(mailer.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@example.com', subject: 'Your Brewly receipt: $31.68' }));
  });

  it('applies a pending proration credit to the invoice total', async () => {
    const { deps, invoices, payments } = setup([subscription({ pendingProrationCents: -500 })]);

    await renewSubscriptions(deps, now);

    expect(invoices.openForPeriod).toHaveBeenCalledWith(expect.objectContaining({ prorationCents: -500, totalCents: 2668 }));
    expect(payments.charge).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 2668 }), expect.anything());
  });

  it('does nothing when no subscription is due', async () => {
    const { deps, payments, mailer } = setup([]);

    expect(await renewSubscriptions(deps, now)).toEqual({ renewed: 0, pending: 0, failed: 0, errored: 0 });
    expect(payments.charge).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });
});
