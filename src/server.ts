import { createApp } from './app';
import { InMemoryCartStore } from './cart/cart';
import { createCatalogRepository } from './catalog/catalogRepository';
import { config } from './config';
import { pool } from './db/query';
import { logger } from './lib/logger';
import { createOrderRepository } from './orders/orderRepository';
import { PayBridgeClient } from './payments/provider';

const app = createApp({
  catalog: createCatalogRepository(),
  carts: new InMemoryCartStore(),
  orders: createOrderRepository(),
  payments: new PayBridgeClient(config.paybridge),
});

const server = app.listen(config.port, () => {
  logger.info('server.started', { port: config.port, env: config.env });
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info('server.stopping', { signal });
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
