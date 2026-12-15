import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, formatCents, type CartItem, type Order, type PlanId, type ShippingAddress } from '../api';
import { PlanPicker } from '../components/PlanPicker';

const TEST_CARDS = [
  { id: 'pm_card_visa', label: 'Visa ending 4242' },
  { id: 'pm_card_mastercard', label: 'Mastercard ending 4444' },
  { id: 'pm_card_chargeDeclined', label: 'Visa ending 0002 (declines)' },
];

const emptyAddress: ShippingAddress = { name: '', line1: '', city: '', region: '', postalCode: '', country: 'US' };

export function CheckoutPage() {
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState<ShippingAddress>(emptyAddress);
  const [paymentMethodId, setPaymentMethodId] = useState(TEST_CARDS[0]!.id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  // Single-coffee carts can be turned into a subscription instead of a one-off order.
  const [subscribable, setSubscribable] = useState<CartItem | null>(null);
  const [planId, setPlanId] = useState<PlanId | null>(null);

  useEffect(() => {
    Promise.all([api.getFeatures(), api.getCart()]).then(([{ features }, { cart }]) => {
      if (features.subscriptions && cart.items.length === 1) setSubscribable(cart.items[0]!);
    });
  }, []);

  const field = (key: keyof ShippingAddress) => ({
    value: address[key] ?? '',
    onChange: (e: { target: { value: string } }) => setAddress({ ...address, [key]: e.target.value }),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (subscribable && planId) {
        const { subscription } = await api.createSubscription({ ...subscribable, planId, email, paymentMethodId, shippingAddress: address });
        window.location.hash = `#/subscription/${subscription.id}`;
        return;
      }
      const result = await api.checkout({ email, paymentMethodId, shippingAddress: address });
      setOrder(result.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (order) {
    return (
      <section>
        <h1>Thanks! Your beans are on the way.</h1>
        <p>
          Order <code>{order.id}</code> · {formatCents(order.totalCents)} · receipt sent to {order.email}
        </p>
      </section>
    );
  }

  return (
    <form className="checkout-form" onSubmit={submit}>
      <h1>Checkout</h1>
      <label>
        Email
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <fieldset>
        <legend>Ship to</legend>
        <input placeholder="Full name" required {...field('name')} />
        <input placeholder="Address" required {...field('line1')} />
        <input placeholder="Apt, suite (optional)" {...field('line2')} />
        <input placeholder="City" required {...field('city')} />
        <input placeholder="State" required {...field('region')} />
        <input placeholder="ZIP" required {...field('postalCode')} />
      </fieldset>
      <label>
        Card
        <select value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
          {TEST_CARDS.map((card) => (
            <option key={card.id} value={card.id}>
              {card.label}
            </option>
          ))}
        </select>
      </label>
      {subscribable && (
        <PlanPicker productId={subscribable.productId} bags={subscribable.quantity} value={planId} onChange={setPlanId} />
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Placing order…' : planId ? 'Start subscription' : 'Place order'}
      </button>
    </form>
  );
}
