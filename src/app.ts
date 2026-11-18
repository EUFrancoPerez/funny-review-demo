import express from 'express';
import { cartRoutes } from './cart/cartRoutes';
import type { CartStore } from './cart/cart';
import { catalogRoutes } from './catalog/catalogRoutes';
import type { CatalogRepository } from './catalog/catalogRepository';
import { checkoutRoutes } from './checkout/checkoutRoutes';
import { errorHandler } from './lib/errors';
import type { OrderRepository } from './orders/orderRepository';
import type { PaymentProvider } from './payments/provider';

export interface AppDeps {
  catalog: CatalogRepository;
  carts: CartStore;
  orders: OrderRepository;
  payments: PaymentProvider;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', catalogRoutes(deps.catalog));
  app.use('/api', cartRoutes(deps.carts, deps.catalog));
  app.use('/api', checkoutRoutes(deps));

  app.use(errorHandler);
  return app;
}
