import { describe, expect, it } from 'vitest';
import { PLANS } from '../../src/billing/plans';
import { renderPaymentFailed } from '../../src/email/templates/paymentFailed';
import { renderReceipt } from '../../src/email/templates/receipt';
import type { SubscriptionInvoice } from '../../src/subscriptions/model';

const subscription = {
  email: 'ada@example.com',
  shippingAddress: { name: 'Ada Lovelace', line1: '12 Analytical Way', city: 'Portland', region: 'OR', postalCode: '97201', country: 'US' },
  bagsPerDelivery: 2,
  grind: 'french_press' as const,
};

const invoice: SubscriptionInvoice = {
  id: 'inv_7Qe2xKpL',
  subscriptionId: 'sub_Hc81mZ0q',
  periodStart: new Date('2026-12-15T08:00:00.000Z'),
  periodEnd: new Date('2026-12-29T08:00:00.000Z'),
  subtotalCents: 3600,
  discountCents: 432,
  shippingCents: 0,
  prorationCents: 0,
  totalCents: 3168,
  currency: 'USD',
  status: 'paid',
  chargeId: 'ch_3Pq81LxVn2',
  attemptCount: 1,
  paidAt: new Date('2026-12-15T08:00:04.000Z'),
  createdAt: new Date('2026-12-15T08:00:00.000Z'),
};

const product = { name: 'Huila Las Flores' };
const manageUrl = 'https://brewly.example/#/subscription/sub_Hc81mZ0q';
const receipt = (overrides: Partial<Parameters<typeof renderReceipt>[0]> = {}) =>
  renderReceipt({ subscription, invoice, plan: PLANS.biweekly, product, nextDelivery: invoice.periodEnd, manageUrl, ...overrides });

describe('email templates', () => {
  it('renders a renewal receipt', () => {
    expect(receipt()).toMatchSnapshot();
  });

  it('renders a receipt with a proration credit and shipping', () => {
    const adjusted = { ...invoice, subtotalCents: 1800, discountCents: 180, shippingCents: 595, prorationCents: -405, totalCents: 1810 };
    const single = { ...subscription, bagsPerDelivery: 1, grind: 'whole_bean' as const };
    expect(receipt({ subscription: single, invoice: adjusted, plan: PLANS.monthly, nextDelivery: null })).toMatchSnapshot();
  });

  it('escapes customer-provided text', () => {
    const html = receipt({ subscription: { ...subscription, shippingAddress: { ...subscription.shippingAddress, name: '<script>alert(1)</script>' } } }).html;
    expect(html).not.toContain('<script>');
    expect(html).toContain('Hi &lt;script&gt;alert(1)&lt;/script&gt;,');
  });

  it('renders the payment failed email with a retry date', () => {
    const retryAt = new Date('2026-12-16T08:00:00.000Z');
    expect(renderPaymentFailed({ subscription, invoice, plan: PLANS.biweekly, retryAt, manageUrl })).toMatchSnapshot();
  });

  it('renders the cancellation notice when retries are exhausted', () => {
    expect(renderPaymentFailed({ subscription, invoice, plan: PLANS.biweekly, retryAt: null, manageUrl })).toMatchSnapshot();
  });
});
