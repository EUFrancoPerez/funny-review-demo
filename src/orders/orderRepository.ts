import type { Grind } from '../cart/cart';
import { pool, query, queryOne, type Db } from '../db/query';
import { newId } from '../lib/ids';
import type { Currency } from '../lib/money';

export type OrderStatus = 'pending' | 'paid' | 'payment_failed' | 'shipped' | 'cancelled';

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface Order {
  id: string;
  email: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  currency: Currency;
  chargeId: string | null;
  shippingAddress: ShippingAddress;
  createdAt: string;
}

export interface NewOrder {
  email: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shippingAddress: ShippingAddress;
  items: Array<{ productId: string; grind: Grind; quantity: number; unitCents: number }>;
}

interface OrderRow {
  id: string;
  email: string;
  status: OrderStatus;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  currency: Currency;
  charge_id: string | null;
  shipping_address: ShippingAddress;
  created_at: Date;
}

function toOrder(row: OrderRow): Order {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    currency: row.currency,
    chargeId: row.charge_id,
    shippingAddress: row.shipping_address,
    createdAt: row.created_at.toISOString(),
  };
}

export interface OrderRepository {
  create(order: NewOrder): Promise<Order>;
  get(orderId: string): Promise<Order | null>;
  markPaid(orderId: string, chargeId: string): Promise<void>;
  markPaymentFailed(orderId: string): Promise<void>;
}

export function createOrderRepository(db: Db = pool): OrderRepository {
  return {
    async create(order) {
      const row = await queryOne<OrderRow>(
        `INSERT INTO orders (id, email, status, subtotal_cents, shipping_cents, total_cents, shipping_address)
         VALUES ($1, $2, 'pending', $3, $4, $5, $6)
         RETURNING *`,
        [
          newId('ord'),
          order.email,
          order.subtotalCents,
          order.shippingCents,
          order.totalCents,
          JSON.stringify(order.shippingAddress),
        ],
        db,
      );
      if (!row) throw new Error('Failed to insert order');

      for (const item of order.items) {
        await query(
          `INSERT INTO order_items (order_id, product_id, grind, quantity, unit_cents) VALUES ($1, $2, $3, $4, $5)`,
          [row.id, item.productId, item.grind, item.quantity, item.unitCents],
          db,
        );
      }
      return toOrder(row);
    },

    async get(orderId) {
      const row = await queryOne<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [orderId], db);
      return row ? toOrder(row) : null;
    },

    async markPaid(orderId, chargeId) {
      await query(
        `UPDATE orders SET status = 'paid', charge_id = $2, updated_at = now() WHERE id = $1`,
        [orderId, chargeId],
        db,
      );
    },

    async markPaymentFailed(orderId) {
      await query(
        `UPDATE orders SET status = 'payment_failed', updated_at = now() WHERE id = $1 AND status = 'pending'`,
        [orderId],
        db,
      );
    },
  };
}
