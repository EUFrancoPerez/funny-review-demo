import express from 'express';
import { cartRoutes } from './cart/cartRoutes';
import type { CartStore } from './cart/cart';
import { catalogRoutes } from './catalog/catalogRoutes';
import type { CatalogRepository } from './catalog/catalogRepository';
import { checkoutRoutes } from './checkout/checkoutRoutes';
import type { FeatureFlags } from './config/featureFlags';
import { errorHandler } from './lib/errors';
import type { OrderRepository } from './orders/orderRepository';
import type { PaymentProvider } from './payments/provider';
import { subscriptionRoutes } from './subscriptions/subscriptionRoutes';
import type { SubscriptionService } from './subscriptions/subscriptionService';
import type { ProviderEventDeps } from './webhooks/providerEvents';
import { webhookRoutes } from './webhooks/webhookRoutes';

export interface AppDeps {
  catalog: CatalogRepository;
  carts: CartStore;
  orders: OrderRepository;
  payments: PaymentProvider;
  subscriptions: SubscriptionService;
  webhooks: ProviderEventDeps & { webhookSecret: string };
  flags: FeatureFlags;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');

  // Registered before express.json(): webhook signatures are computed over the raw body.
  app.use(webhookRoutes(deps.webhooks));
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/features', (_req, res) => {
    res.json({ features: deps.flags });
  });

  app.use('/api', catalogRoutes(deps.catalog));
  app.use('/api', cartRoutes(deps.carts, deps.catalog));
  app.use('/api', checkoutRoutes(deps));
  if (deps.flags.subscriptions) {
    app.use('/api', subscriptionRoutes(deps.subscriptions, deps.catalog));
  }

  app.use(errorHandler);
  return app;
}
