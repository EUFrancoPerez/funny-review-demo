import type { Plan } from '../../billing/plans';
import { formatCents } from '../../lib/money';
import type { Subscription, SubscriptionInvoice } from '../../subscriptions/model';
import type { EmailMessage } from '../mailer';
import { escapeHtml, firstName, formatDate, renderLayout } from './layout';

export interface PaymentFailedData {
  subscription: Pick<Subscription, 'email' | 'shippingAddress'>;
  invoice: Pick<SubscriptionInvoice, 'id' | 'totalCents'>;
  plan: Plan;
  /** Next automatic attempt; null when the subscription has been cancelled. */
  retryAt: Date | null;
  manageUrl: string;
}

export function renderPaymentFailed({ subscription, invoice, plan, retryAt, manageUrl }: PaymentFailedData): EmailMessage {
  const name = firstName(subscription.shippingAddress.name);
  const amount = formatCents(invoice.totalCents);
  const outcome = retryAt
    ? `We will try again on ${formatDate(retryAt)}. Updating your card before then keeps your deliveries on schedule.`
    : 'After several attempts we have cancelled your subscription. You can restart it any time.';

  const body = `                <p>Hi ${escapeHtml(name)},</p>
                <p>We could not charge ${amount} for your ${escapeHtml(plan.name.toLowerCase())} Brewly delivery (invoice ${invoice.id}).</p>
                <p>${outcome}</p>
                <p><a href="${escapeHtml(manageUrl)}" style="color:#9b4a1b;">Update your payment details</a></p>`;

  return {
    to: subscription.email,
    subject: retryAt ? 'Action needed: your Brewly payment did not go through' : 'Your Brewly subscription has been cancelled',
    html: renderLayout({ title: 'Payment problem', preheader: `We could not charge ${amount}`, body }),
    text: [
      `Hi ${name},`,
      '',
      `We could not charge ${amount} for your ${plan.name.toLowerCase()} Brewly delivery (invoice ${invoice.id}).`,
      outcome,
      '',
      `Update your payment details: ${manageUrl}`,
    ].join('\n'),
  };
}
