import { describe, expect, it } from 'vitest';
import {
  addItem,
  calculateTotals,
  FLAT_SHIPPING_CENTS,
  MAX_QUANTITY_PER_ITEM,
  removeItem,
  updateQuantity,
  type Cart,
} from '../src/cart/cart';
import type { Product } from '../src/catalog/catalogRepository';

const product = (id: string, priceCents: number): Product => ({
  id,
  sku: id.toUpperCase(),
  name: `Coffee ${id}`,
  origin: 'Huila, Colombia',
  roast: 'medium',
  tastingNotes: ['cocoa'],
  priceCents,
  weightGrams: 340,
  inStock: true,
});

const emptyCart = (): Cart => ({ id: 'cart_1', items: [], updatedAt: '2026-01-01T00:00:00.000Z' });

describe('cart', () => {
  it('merges lines for the same product and grind', () => {
    let cart = addItem(emptyCart(), { productId: 'p1', grind: 'filter', quantity: 1 });
    cart = addItem(cart, { productId: 'p1', grind: 'filter', quantity: 2 });
    cart = addItem(cart, { productId: 'p1', grind: 'espresso', quantity: 1 });

    expect(cart.items).toEqual([
      { productId: 'p1', grind: 'filter', quantity: 3 },
      { productId: 'p1', grind: 'espresso', quantity: 1 },
    ]);
  });

  it('caps quantity per line', () => {
    const cart = addItem(emptyCart(), { productId: 'p1', grind: 'filter', quantity: 50 });
    expect(cart.items[0]?.quantity).toBe(MAX_QUANTITY_PER_ITEM);
  });

  it('removes a line when quantity drops to zero', () => {
    const cart = addItem(emptyCart(), { productId: 'p1', grind: 'filter', quantity: 2 });
    expect(updateQuantity(cart, 'p1', 'filter', 0).items).toEqual([]);
    expect(removeItem(cart, 'p1', 'filter').items).toEqual([]);
  });

  it('charges flat shipping below the free-shipping threshold', () => {
    const cart = addItem(emptyCart(), { productId: 'p1', grind: 'whole_bean', quantity: 1 });
    const totals = calculateTotals(cart, [product('p1', 1800)]);
    expect(totals).toEqual({
      itemCount: 1,
      subtotalCents: 1800,
      shippingCents: FLAT_SHIPPING_CENTS,
      totalCents: 1800 + FLAT_SHIPPING_CENTS,
    });
  });

  it('ships free at or above the threshold', () => {
    const cart = addItem(emptyCart(), { productId: 'p1', grind: 'whole_bean', quantity: 2 });
    const totals = calculateTotals(cart, [product('p1', 2000)]);
    expect(totals.shippingCents).toBe(0);
    expect(totals.totalCents).toBe(4000);
  });
});
