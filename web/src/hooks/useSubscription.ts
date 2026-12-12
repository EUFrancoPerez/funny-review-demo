import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type Invoice, type Subscription, type SubscriptionChange } from '../api';

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

export function useSubscription(id: string) {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [sub, inv] = await Promise.all([api.getSubscription(id), api.listInvoices(id)]);
      setSubscription(sub.subscription);
      setInvoices(inv.invoices);
      setError(null);
    } catch (err) {
      setError(message(err, 'We could not load your subscription.'));
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(update: () => Promise<{ subscription: Subscription }>) {
    setBusy(true);
    setError(null);
    try {
      setSubscription((await update()).subscription);
    } catch (err) {
      setError(message(err, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return {
    subscription,
    invoices,
    busy,
    error,
    pause: () => run(() => api.subscriptionAction(id, 'pause')),
    resume: () => run(() => api.subscriptionAction(id, 'resume')),
    cancel: () => run(() => api.subscriptionAction(id, 'cancel')),
    change: (change: SubscriptionChange) => run(() => api.updateSubscription(id, change)),
  };
}
