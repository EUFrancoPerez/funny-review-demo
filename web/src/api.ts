export type Grind = 'whole_bean' | 'espresso' | 'filter' | 'french_press';

export interface Product {
  id: string;
  name: string;
  origin: string;
  roast: 'light' | 'medium' | 'dark';
  tastingNotes: string[];
  priceCents: number;
  weightGrams: number;
  inStock: boolean;
}

export interface CartItem {
  productId: string;
  grind: Grind;
  quantity: number;
}

export interface CartResponse {
  cart: { id: string; items: CartItem[] };
  products: Product[];
  totals: { itemCount: number; subtotalCents: number; shippingCents: number; totalCents: number };
}

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: 'US';
}

export interface Order {
  id: string;
  status: string;
  totalCents: number;
  email: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const CART_ID_KEY = 'brewly.cartId';

export function getCartId(): string {
  let id = localStorage.getItem(CART_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(CART_ID_KEY, id);
  }
  return id;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body?.error?.code ?? 'unknown', body?.error?.message ?? res.statusText);
  }
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  listProducts: () => request<{ products: Product[] }>('/products'),
  getCart: () => request<CartResponse>(`/cart/${getCartId()}`),
  addToCart: (productId: string, quantity: number, grind: Grind) =>
    request<CartResponse>(`/cart/${getCartId()}/items`, json('POST', { productId, quantity, grind })),
  updateQuantity: (productId: string, grind: Grind, quantity: number) =>
    request<CartResponse>(`/cart/${getCartId()}/items/${productId}`, json('PATCH', { grind, quantity })),
  checkout: (input: { email: string; paymentMethodId: string; shippingAddress: ShippingAddress }) =>
    request<{ order: Order }>('/checkout', json('POST', { ...input, cartId: getCartId() })),
};

export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}
