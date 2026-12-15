import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryCartStore } from '../src/cart/cart';
import type { CatalogRepository, Product } from '../src/catalog/catalogRepository';
import { checkout, type CheckoutDeps } from '../src/checkout/checkoutService';
import type { Order, OrderRepository } from '../src/orders/orderRepository';
import { CardDeclinedError, type PaymentProvider } from '../src/payments/provider';

const ethiopia: Product = {
  id: 'prod_yirga',
  sku: 'ETH-YIR-340',
  name: 'Yirgacheffe Kochere',
  origin: 'Gedeo, Ethiopia',
  roast: 'light',
  tastingNotes: ['jasmine', 'bergamot', 'peach'],
  priceCents: 2200,
  weightGrams: 340,
  inStock: true,
};

const address = {
  name: 'Ada Lovelace',
  line1: '12 Analytical Way',
  city: 'Portland',
  region: 'OR',
  postalCode: '97201',
  country: 'US',
};

function fakeOrders(): OrderRepository & { saved: Order[] } {
  const saved: Order[] = [];
  return {
    saved,
    create: vi.fn(async (input) => {
      const order: Order = {
        id: `ord_${saved.length + 1}`,
        email: input.email,
        status: 'pending',
        subtotalCents: input.subtotalCents,
        shippingCents: input.shippingCents,
        totalCents: input.totalCents,
        currency: 'USD',
        chargeId: null,
        shippingAddress: input.shippingAddress,
        createdAt: new Date().toISOString(),
      };
      saved.push(order);
      return order;
    }),
    get: vi.fn(async (id) => saved.find((order) => order.id === id) ?? null),
    markPaid: vi.fn(async () => {}),
    markPaymentFailed: vi.fn(async () => {}),
  };
}

describe('checkout', () => {
  let deps: CheckoutDeps & { orders: ReturnType<typeof fakeOrders> };
  let payments: { charge: ReturnType<typeof vi.fn>; getCharge: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    const carts = new InMemoryCartStore();
    await carts.save({
      id: 'cart_1',
      items: [{ productId: ethiopia.id, grind: 'filter', quantity: 2 }],
      updatedAt: new Date().toISOString(),
    });
    const catalog: CatalogRepository = {
      listProducts: async () => [ethiopia],
      getProduct: async (id) => (id === ethiopia.id ? ethiopia : null),
      getProductsByIds: async () => [ethiopia],
    };
    payments = {
      charge: vi.fn().mockResolvedValue({
        id: 'ch_123',
        status: 'succeeded',
        amountCents: 4400,
        currency: 'USD',
        createdAt: new Date().toISOString(),
      }),
      getCharge: vi.fn(),
    };
    deps = { carts, catalog, orders: fakeOrders(), payments: payments as unknown as PaymentProvider };
  });

  const input = { cartId: 'cart_1', email: 'ada@example.com', paymentMethodId: 'pm_card_visa', shippingAddress: address };

  it('charges the order total once, keyed by order id', async () => {
    const order = await checkout(deps, input);

    expect(order.status).toBe('paid');
    expect(payments.charge).toHaveBeenCalledTimes(1);
    expect(payments.charge).toHaveBeenCalledWith(
      expect.objectContaining({ amountCents: 4400, currency: 'USD', paymentMethodId: 'pm_card_visa' }),
      expect.objectContaining({ idempotencyKey: 'order_ord_1' }),
    );
    expect(deps.orders.markPaid).toHaveBeenCalledWith('ord_1', 'ch_123');
    expect((await deps.carts.get('cart_1')).items).toEqual([]);
  });

  it('marks the order failed and returns 402 when the card is declined', async () => {
    payments.charge.mockRejectedValueOnce(new CardDeclinedError('Your card was declined.', 'insufficient_funds'));

    await expect(checkout(deps, input)).rejects.toMatchObject({ status: 402, code: 'payment_failed' });
    expect(deps.orders.markPaymentFailed).toHaveBeenCalledWith('ord_1');
    expect((await deps.carts.get('cart_1')).items).toHaveLength(1);
  });

  it('rejects an empty cart without creating an order', async () => {
    await deps.carts.clear('cart_1');

    await expect(checkout(deps, input)).rejects.toMatchObject({ status: 400, code: 'empty_cart' });
    expect(deps.orders.create).not.toHaveBeenCalled();
  });
});
