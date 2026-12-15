import type { Plan } from '../../billing/plans';
import type { Product } from '../../catalog/catalogRepository';
import { formatCents } from '../../lib/money';
import type { Subscription, SubscriptionInvoice } from '../../subscriptions/model';
import type { EmailMessage } from '../mailer';
import { escapeHtml, firstName, formatDate, renderLayout } from './layout';

export interface ReceiptData {
  subscription: Pick<Subscription, 'email' | 'shippingAddress' | 'bagsPerDelivery' | 'grind'>;
  invoice: SubscriptionInvoice;
  plan: Plan;
  product: Pick<Product, 'name'>;
  nextDelivery: Date | null;
  manageUrl: string;
}

const signed = (cents: number) => (cents < 0 ? `-${formatCents(-cents)}` : formatCents(cents));

export function renderReceipt({ subscription, invoice, plan, product, nextDelivery, manageUrl }: ReceiptData): EmailMessage {
  const bags = subscription.bagsPerDelivery === 1 ? '1 bag' : `${subscription.bagsPerDelivery} bags`;
  const lines: Array<[string, string]> = [[`${product.name}, ${bags} (${subscription.grind.replace('_', ' ')})`, formatCents(invoice.subtotalCents)]];
  if (invoice.discountCents > 0) lines.push(['Subscriber savings', `-${formatCents(invoice.discountCents)}`]);
  if (invoice.prorationCents !== 0) lines.push(['Plan change adjustment', signed(invoice.prorationCents)]);
  lines.push(['Shipping', invoice.shippingCents === 0 ? 'Free' : formatCents(invoice.shippingCents)]);
  lines.push(['Total paid', formatCents(invoice.totalCents)]);

  const period = `${formatDate(invoice.periodStart)} to ${formatDate(invoice.periodEnd)}`;
  const name = firstName(subscription.shippingAddress.name);
  const rows = lines
    .map(([label, amount]) => `                  <tr><td>${escapeHtml(label)}</td><td align="right">${amount}</td></tr>`)
    .join('\n');

  const body = `                <p>Hi ${escapeHtml(name)},</p>
                <p>Thanks for brewing with us. Here is the receipt for your ${escapeHtml(plan.name.toLowerCase())} delivery.</p>
                <table role="presentation" width="100%" cellpadding="4" cellspacing="0" style="margin:16px 0;">
${rows}
                </table>
                <p style="font-size:13px;color:#8a7767;">Invoice ${invoice.id} · ${period} · Charge ${invoice.chargeId ?? 'pending'}</p>
${nextDelivery ? `                <p>Your next delivery is scheduled for <strong>${formatDate(nextDelivery)}</strong>.</p>\n` : ''}                <p><a href="${escapeHtml(manageUrl)}" style="color:#9b4a1b;">Manage your subscription</a></p>`;

  const text = [
    `Hi ${name},`,
    '',
    `Thanks for brewing with us. Here is the receipt for your ${plan.name.toLowerCase()} delivery.`,
    '',
    ...lines.map(([label, amount]) => `${label}: ${amount}`),
    '',
    `Invoice ${invoice.id} · ${period}`,
    ...(nextDelivery ? [`Next delivery: ${formatDate(nextDelivery)}`] : []),
    `Manage your subscription: ${manageUrl}`,
  ].join('\n');

  return {
    to: subscription.email,
    subject: `Your Brewly receipt: ${formatCents(invoice.totalCents)}`,
    html: renderLayout({ title: 'Your Brewly receipt', preheader: `${product.name}, ${period}`, body }),
    text,
  };
}
