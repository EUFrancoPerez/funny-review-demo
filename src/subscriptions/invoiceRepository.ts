import { camelizeRow, pool, query, queryOne, type Db } from '../db/query';
import { newId } from '../lib/ids';
import type { SubscriptionInvoice } from './model';

const toInvoice = (row: object) => camelizeRow<SubscriptionInvoice>(row);

export type InvoiceDraft = Pick<
  SubscriptionInvoice,
  'subscriptionId' | 'periodStart' | 'periodEnd' | 'subtotalCents' | 'discountCents' | 'shippingCents' | 'prorationCents' | 'totalCents'
>;

export interface InvoiceRepository {
  /**
   * Returns the invoice for (subscription, period), creating it if needed. Re-opening an
   * existing unpaid invoice bumps `attemptCount` and refreshes the amounts.
   */
  openForPeriod(draft: InvoiceDraft, db?: Db): Promise<SubscriptionInvoice>;
  get(id: string): Promise<SubscriptionInvoice | null>;
  listForSubscription(subscriptionId: string, limit?: number): Promise<SubscriptionInvoice[]>;
  countPaid(subscriptionId: string): Promise<number>;
  attachCharge(id: string, chargeId: string): Promise<void>;
  markPaid(id: string, chargeId: string, paidAt: Date, db?: Db): Promise<void>;
  markFailed(id: string, db?: Db): Promise<void>;
}

export function createInvoiceRepository(defaultDb: Db = pool): InvoiceRepository {
  return {
    async openForPeriod(draft, db = defaultDb) {
      const row = await queryOne(
        `INSERT INTO subscription_invoices (
           id, subscription_id, period_start, period_end, subtotal_cents, discount_cents,
           shipping_cents, proration_cents, total_cents, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open')
         ON CONFLICT (subscription_id, period_start) DO UPDATE
           SET subtotal_cents = EXCLUDED.subtotal_cents,
               discount_cents = EXCLUDED.discount_cents,
               shipping_cents = EXCLUDED.shipping_cents,
               proration_cents = EXCLUDED.proration_cents,
               total_cents = EXCLUDED.total_cents,
               status = 'open',
               attempt_count = subscription_invoices.attempt_count + 1,
               updated_at = now()
           WHERE subscription_invoices.status <> 'paid'
         RETURNING *`,
        [
          newId('inv'),
          draft.subscriptionId,
          draft.periodStart,
          draft.periodEnd,
          draft.subtotalCents,
          draft.discountCents,
          draft.shippingCents,
          draft.prorationCents,
          draft.totalCents,
        ],
        db,
      );
      if (!row) throw new Error(`Invoice for ${draft.subscriptionId} @ ${draft.periodStart.toISOString()} is already paid`);
      return toInvoice(row);
    },

    async get(id) {
      const row = await queryOne(`SELECT * FROM subscription_invoices WHERE id = $1`, [id], defaultDb);
      return row ? toInvoice(row) : null;
    },

    async listForSubscription(subscriptionId, limit = 24) {
      const rows = await query(
        `SELECT * FROM subscription_invoices WHERE subscription_id = $1 ORDER BY period_start DESC LIMIT $2`,
        [subscriptionId, limit],
        defaultDb,
      );
      return rows.map(toInvoice);
    },

    async countPaid(subscriptionId) {
      const row = await queryOne<{ count: string }>(
        `SELECT count(*) FROM subscription_invoices WHERE subscription_id = $1 AND status = 'paid'`,
        [subscriptionId],
        defaultDb,
      );
      return Number(row?.count ?? 0);
    },

    async attachCharge(id, chargeId) {
      await query(
        `UPDATE subscription_invoices SET charge_id = $2, updated_at = now() WHERE id = $1`,
        [id, chargeId],
        defaultDb,
      );
    },

    async markPaid(id, chargeId, paidAt, db = defaultDb) {
      await query(
        `UPDATE subscription_invoices
            SET status = 'paid', charge_id = $2, paid_at = $3, updated_at = now()
          WHERE id = $1`,
        [id, chargeId, paidAt],
        db,
      );
    },

    async markFailed(id, db = defaultDb) {
      await query(
        `UPDATE subscription_invoices SET status = 'failed', updated_at = now() WHERE id = $1 AND status = 'open'`,
        [id],
        db,
      );
    },
  };
}
