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

export type PlanId = 'weekly' | 'biweekly' | 'monthly';

export interface PlanQuote {
  id: PlanId;
  name: string;
  tagline: string;
  discountPercent: number;
  freeShipping: boolean;
  price: { subtotalCents: number; shippingCents: number; totalCents: number };
}

export interface Subscription {
  id: string;
  planId: PlanId;
  productId: string;
  grind: Grind;
  bagsPerDelivery: number;
  status: 'active' | 'paused' | 'past_due' | 'cancelled';
  nextRenewalAt: string | null;
}

export interface Invoice {
  id: string;
  periodStart: string;
  periodEnd: string;
  totalCents: number;
  status: 'open' | 'paid' | 'failed' | 'void';
}

export type SubscriptionChange = Partial<Pick<Subscription, 'planId' | 'bagsPerDelivery' | 'grind'>>;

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

  getFeatures: () => request<{ features: { subscriptions: boolean } }>('/features'),
  listPlans: (productId: string, bags: number) =>
    request<{ plans: PlanQuote[] }>(`/plans?productId=${encodeURIComponent(productId)}&bags=${bags}`),
  createSubscription: (input: CartItem & { planId: PlanId; email: string; paymentMethodId: string; shippingAddress: ShippingAddress }) =>
    request<{ subscription: Subscription }>('/subscriptions', json('POST', { ...input, bagsPerDelivery: input.quantity })),
  getSubscription: (id: string) => request<{ subscription: Subscription }>(`/subscriptions/${id}`),
  updateSubscription: (id: string, change: SubscriptionChange) =>
    request<{ subscription: Subscription }>(`/subscriptions/${id}`, json('PATCH', change)),
  subscriptionAction: (id: string, action: 'pause' | 'resume' | 'cancel') =>
    request<{ subscription: Subscription }>(`/subscriptions/${id}/${action}`, { method: 'POST' }),
  listInvoices: (id: string) => request<{ invoices: Invoice[] }>(`/subscriptions/${id}/invoices`),
};

export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}
