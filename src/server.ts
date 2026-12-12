import { createApp } from './app';
import { InMemoryCartStore } from './cart/cart';
import { createCatalogRepository } from './catalog/catalogRepository';
import { config } from './config';
import { pool, withTransaction } from './db/query';
import { createLogMailer, createSmtpMailer } from './email/mailer';
import { renewSubscriptions } from './jobs/renewSubscriptions';
import { logger } from './lib/logger';
import { createOrderRepository } from './orders/orderRepository';
import { PayBridgeClient } from './payments/provider';
import { createInvoiceRepository } from './subscriptions/invoiceRepository';
import { createSubscriptionRepository } from './subscriptions/subscriptionRepository';
import { createSubscriptionService } from './subscriptions/subscriptionService';

const RENEWAL_INTERVAL_MS = 5 * 60 * 1000;

const catalog = createCatalogRepository();
const orders = createOrderRepository();
const subscriptions = createSubscriptionRepository();
const invoices = createInvoiceRepository();
const payments = new PayBridgeClient(config.paybridge);
const { smtpUrl, from } = config.mail;
const mailer = smtpUrl ? createSmtpMailer({ smtpUrl, from }) : createLogMailer(logger);

const app = createApp({
  catalog,
  carts: new InMemoryCartStore(),
  orders,
  payments,
  subscriptions: createSubscriptionService({ subscriptions, invoices, catalog, couponsEnabled: config.features.subscriptionCoupons }),
  webhooks: { orders, invoices, subscriptions, transaction: withTransaction, logger, webhookSecret: config.paybridge.webhookSecret },
  flags: config.features,
});

const server = app.listen(config.port, () => {
  logger.info('server.started', { port: config.port, env: config.env, features: config.features });
});

let renewalTimer: NodeJS.Timeout | undefined;
if (config.features.subscriptions) {
  const renewalDeps = { subscriptions, invoices, catalog, payments, mailer, transaction: withTransaction, logger, publicUrl: config.publicUrl };
  let running = false;
  renewalTimer = setInterval(() => {
    if (running) return;
    running = true;
    renewSubscriptions(renewalDeps)
      .catch((err) => logger.error('renewals.run_failed', { message: err instanceof Error ? err.message : String(err) }))
      .finally(() => (running = false));
  }, RENEWAL_INTERVAL_MS);
}

function shutdown(signal: NodeJS.Signals): void {
  logger.info('server.stopping', { signal });
  clearInterval(renewalTimer);
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
