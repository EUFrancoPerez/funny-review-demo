import { camelizeRow, pool, query, queryOne, type Db } from '../db/query';
import { newId } from '../lib/ids';
import type { Subscription } from './model';

const toSubscription = (row: object) => camelizeRow<Subscription>(row);

export type NewSubscription = Omit<
  Subscription,
  'id' | 'status' | 'pendingProrationCents' | 'failedRenewalCount' | 'pausedAt' | 'cancelledAt' | 'createdAt'
>;

export type SubscriptionPatch = Partial<
  Pick<Subscription, 'planId' | 'bagsPerDelivery' | 'grind' | 'status' | 'nextRenewalAt' | 'pendingProrationCents' | 'pausedAt' | 'cancelledAt'>
>;

const PATCH_COLUMNS: Record<keyof SubscriptionPatch, string> = {
  planId: 'plan_id',
  bagsPerDelivery: 'bags_per_delivery',
  grind: 'grind',
  status: 'status',
  nextRenewalAt: 'next_renewal_at',
  pendingProrationCents: 'pending_proration_cents',
  pausedAt: 'paused_at',
  cancelledAt: 'cancelled_at',
};

export interface SubscriptionRepository {
  create(input: NewSubscription): Promise<Subscription>;
  get(id: string): Promise<Subscription | null>;
  findDue(now: Date, limit: number): Promise<Subscription[]>;
  update(id: string, patch: SubscriptionPatch): Promise<Subscription>;
  advancePeriod(id: string, period: { start: Date; end: Date }, db?: Db): Promise<void>;
  recordFailedRenewal(id: string, retryAt: Date | null, db?: Db): Promise<void>;
}

export function createSubscriptionRepository(defaultDb: Db = pool): SubscriptionRepository {
  return {
    async create(input) {
      const row = await queryOne(
        `INSERT INTO subscriptions (
           id, email, payment_method_id, plan_id, product_id, grind, bags_per_delivery, status,
           coupon_code, shipping_address, current_period_start, current_period_end, next_renewal_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          newId('sub'),
          input.email,
          input.paymentMethodId,
          input.planId,
          input.productId,
          input.grind,
          input.bagsPerDelivery,
          input.couponCode,
          JSON.stringify(input.shippingAddress),
          input.currentPeriodStart,
          input.currentPeriodEnd,
          input.nextRenewalAt,
        ],
        defaultDb,
      );
      if (!row) throw new Error('Failed to insert subscription');
      return toSubscription(row);
    },

    async get(id) {
      const row = await queryOne(`SELECT * FROM subscriptions WHERE id = $1`, [id], defaultDb);
      return row ? toSubscription(row) : null;
    },

    async findDue(now, limit) {
      const rows = await query(
        `SELECT * FROM subscriptions
          WHERE status IN ('active', 'past_due')
            AND next_renewal_at IS NOT NULL
            AND next_renewal_at <= $1
          ORDER BY next_renewal_at
          LIMIT $2`,
        [now, limit],
        defaultDb,
      );
      return rows.map(toSubscription);
    },

    async update(id, patch) {
      const entries = Object.entries(patch).filter(([, value]) => value !== undefined);
      const sets = entries.map(([key], i) => `${PATCH_COLUMNS[key as keyof SubscriptionPatch]} = $${i + 2}`);
      const row = await queryOne(
        `UPDATE subscriptions SET ${[...sets, 'updated_at = now()'].join(', ')} WHERE id = $1 RETURNING *`,
        [id, ...entries.map(([, value]) => value)],
        defaultDb,
      );
      if (!row) throw new Error(`Subscription ${id} not found`);
      return toSubscription(row);
    },

    async advancePeriod(id, period, db = defaultDb) {
      await query(
        `UPDATE subscriptions
            SET current_period_start = $2, current_period_end = $3, next_renewal_at = $3,
                status = 'active', failed_renewal_count = 0, pending_proration_cents = 0, updated_at = now()
          WHERE id = $1`,
        [id, period.start, period.end],
        db,
      );
    },

    async recordFailedRenewal(id, retryAt, db = defaultDb) {
      await query(
        `UPDATE subscriptions
            SET failed_renewal_count = failed_renewal_count + 1,
                status = CASE WHEN $2::timestamptz IS NULL THEN 'cancelled' ELSE 'past_due' END,
                cancelled_at = CASE WHEN $2::timestamptz IS NULL THEN now() ELSE cancelled_at END,
                next_renewal_at = $2,
                updated_at = now()
          WHERE id = $1`,
        [id, retryAt],
        db,
      );
    },
  };
}
