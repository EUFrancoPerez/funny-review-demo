import { calculateTotals, type CartStore } from '../cart/cart';
import type { CatalogRepository } from '../catalog/catalogRepository';
import { HttpError, PaymentRequiredError } from '../lib/errors';
import { logger } from '../lib/logger';
import type { Order, OrderRepository, ShippingAddress } from '../orders/orderRepository';
import { chargeWithRetry, ChargeRetriesExhaustedError } from '../payments/chargeWithRetry';
import { CardDeclinedError, type PaymentProvider } from '../payments/provider';

export interface CheckoutDeps {
  carts: CartStore;
  catalog: CatalogRepository;
  orders: OrderRepository;
  payments: PaymentProvider;
}

export interface CheckoutInput {
  cartId: string;
  email: string;
  paymentMethodId: string;
  shippingAddress: ShippingAddress;
}

export async function checkout(deps: CheckoutDeps, input: CheckoutInput): Promise<Order> {
  const cart = await deps.carts.get(input.cartId);
  if (cart.items.length === 0) {
    throw new HttpError(400, 'Your cart is empty', 'empty_cart');
  }

  const products = await deps.catalog.getProductsByIds(cart.items.map((item) => item.productId));
  const unavailable = products.filter((product) => !product.inStock);
  if (unavailable.length > 0) {
    const names = unavailable.map((product) => product.name).join(', ');
    throw new HttpError(409, `Sold out: ${names}`, 'out_of_stock');
  }

  const totals = calculateTotals(cart, products);
  const priceById = new Map(products.map((product) => [product.id, product.priceCents]));

  const order = await deps.orders.create({
    email: input.email,
    subtotalCents: totals.subtotalCents,
    shippingCents: totals.shippingCents,
    totalCents: totals.totalCents,
    shippingAddress: input.shippingAddress,
    items: cart.items.map((item) => ({
      productId: item.productId,
      grind: item.grind,
      quantity: item.quantity,
      unitCents: priceById.get(item.productId)!,
    })),
  });

  const log = logger.child({ orderId: order.id });

  try {
    const charge = await chargeWithRetry(
      deps.payments,
      {
        amountCents: order.totalCents,
        currency: order.currency,
        paymentMethodId: input.paymentMethodId,
        description: `Brewly order ${order.id}`,
        metadata: { orderId: order.id },
      },
      { idempotencyKey: `order_${order.id}`, logger: log },
    );

    await deps.orders.markPaid(order.id, charge.id);
    await deps.carts.clear(cart.id);
    log.info('checkout.completed', { chargeId: charge.id, totalCents: order.totalCents });
    return { ...order, status: 'paid', chargeId: charge.id };
  } catch (err) {
    await deps.orders.markPaymentFailed(order.id);
    if (err instanceof CardDeclinedError) {
      log.info('checkout.card_declined', { declineCode: err.declineCode });
      throw new PaymentRequiredError(err.message);
    }
    if (err instanceof ChargeRetriesExhaustedError) {
      log.error('checkout.payment_unavailable', { attempts: err.attempts });
      throw new HttpError(503, 'Our payment provider is having trouble. Please try again in a minute.', 'payment_unavailable');
    }
    log.error('checkout.charge_failed', { message: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}
