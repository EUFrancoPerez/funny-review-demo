import { useState } from 'react';
import type { Subscription } from '../api';
import { InvoiceList } from '../components/InvoiceList';
import { PlanPicker } from '../components/PlanPicker';
import { useSubscription } from '../hooks/useSubscription';

const STATUS_COPY: Record<Subscription['status'], string> = {
  active: 'Active',
  paused: 'Paused',
  past_due: 'Payment issue: we will retry soon',
  cancelled: 'Cancelled',
};

export function SubscriptionSettingsPage({ subscriptionId }: { subscriptionId: string }) {
  const { subscription, invoices, busy, error, pause, resume, cancel, change } = useSubscription(subscriptionId);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!subscription) {
    return error ? <p className="error">{error}</p> : <p className="muted">Loading your subscription…</p>;
  }

  const { status } = subscription;
  const nextDelivery = subscription.nextRenewalAt && new Date(subscription.nextRenewalAt).toLocaleDateString();

  return (
    <section className="subscription-settings">
      <h1>Your subscription</h1>
      <p>
        {STATUS_COPY[status]}
        {nextDelivery && ` · next delivery ${nextDelivery}`}
      </p>
      {error && <p className="error" role="alert">{error}</p>}

      {(status === 'active' || status === 'paused') && (
        <>
          <PlanPicker
            productId={subscription.productId}
            bags={subscription.bagsPerDelivery}
            value={subscription.planId}
            disabled={busy}
            onChange={(planId) => change({ planId })}
          />
          <label>
            Bags per delivery
            <select value={subscription.bagsPerDelivery} disabled={busy} onChange={(e) => change({ bagsPerDelivery: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </>
      )}

      <div className="actions">
        {status === 'active' && <button disabled={busy} onClick={pause}>Pause deliveries</button>}
        {status === 'paused' && <button disabled={busy} onClick={resume}>Resume deliveries</button>}
        {status !== 'cancelled' && !confirmCancel && (
          <button className="link" onClick={() => setConfirmCancel(true)}>Cancel subscription</button>
        )}
        {status !== 'cancelled' && confirmCancel && (
          <button className="danger" disabled={busy} onClick={cancel}>Yes, cancel my subscription</button>
        )}
      </div>

      <h2>Invoices</h2>
      <InvoiceList invoices={invoices} />
    </section>
  );
}
