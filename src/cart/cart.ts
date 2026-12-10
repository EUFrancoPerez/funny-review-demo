import type { Product } from '../catalog/catalogRepository';
import { sumCents } from '../lib/money';

export const FREE_SHIPPING_THRESHOLD_CENTS = 4000;
export const FLAT_SHIPPING_CENTS = 595;
export const MAX_QUANTITY_PER_ITEM = 10;

export type Grind = 'whole_bean' | 'espresso' | 'filter' | 'french_press';

export interface CartItem {
  productId: string;
  grind: Grind;
  quantity: number;
}

export interface Cart {
  id: string;
  items: CartItem[];
  updatedAt: string;
}

export interface CartTotals {
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

type LineKey = Pick<CartItem, 'productId' | 'grind'>;

const sameLine = (a: LineKey, b: LineKey) => a.productId === b.productId && a.grind === b.grind;

function touch(cart: Cart, items: CartItem[]): Cart {
  return { ...cart, items, updatedAt: new Date().toISOString() };
}

export function addItem(cart: Cart, item: CartItem): Cart {
  const existing = cart.items.find((line) => sameLine(line, item));
  if (!existing) {
    const quantity = Math.min(item.quantity, MAX_QUANTITY_PER_ITEM);
    return touch(cart, [...cart.items, { ...item, quantity }]);
  }
  return updateQuantity(cart, item.productId, item.grind, existing.quantity + item.quantity);
}

export function updateQuantity(cart: Cart, productId: string, grind: Grind, quantity: number): Cart {
  if (quantity <= 0) return removeItem(cart, productId, grind);
  const capped = Math.min(quantity, MAX_QUANTITY_PER_ITEM);
  return touch(
    cart,
    cart.items.map((line) => (sameLine(line, { productId, grind }) ? { ...line, quantity: capped } : line)),
  );
}

export function removeItem(cart: Cart, productId: string, grind: Grind): Cart {
  return touch(
    cart,
    cart.items.filter((line) => !sameLine(line, { productId, grind })),
  );
}

export interface ShippingOptions {
  /** Subscriptions on weekly/biweekly plans always ship free. */
  freeShipping?: boolean;
}

export function calculateShipping(subtotalCents: number, options: ShippingOptions = {}): number {
  if (options.freeShipping || subtotalCents === 0) return 0;
  return subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : FLAT_SHIPPING_CENTS;
}

export function calculateTotals(cart: Cart, products: Product[]): CartTotals {
  const byId = new Map(products.map((product) => [product.id, product]));
  const lineTotals = cart.items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) throw new Error(`Unknown product in cart: ${item.productId}`);
    return product.priceCents * item.quantity;
  });

  const subtotalCents = sumCents(lineTotals);
  const shippingCents = calculateShipping(subtotalCents);

  return {
    itemCount: cart.items.reduce((count, item) => count + item.quantity, 0),
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}

export interface CartStore {
  get(id: string): Promise<Cart>;
  save(cart: Cart): Promise<void>;
  clear(id: string): Promise<void>;
}

/** Carts live in memory for now; they are cheap to lose and we only run one API instance. */
export class InMemoryCartStore implements CartStore {
  private readonly carts = new Map<string, Cart>();

  async get(id: string): Promise<Cart> {
    return this.carts.get(id) ?? { id, items: [], updatedAt: new Date().toISOString() };
  }

  async save(cart: Cart): Promise<void> {
    this.carts.set(cart.id, cart);
  }

  async clear(id: string): Promise<void> {
    this.carts.delete(id);
  }
}
