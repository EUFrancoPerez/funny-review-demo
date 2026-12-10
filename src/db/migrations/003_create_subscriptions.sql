CREATE TABLE subscriptions (
  id                       TEXT PRIMARY KEY,
  email                    TEXT NOT NULL,
  payment_method_id        TEXT NOT NULL,
  plan_id                  TEXT NOT NULL CHECK (plan_id IN ('weekly', 'biweekly', 'monthly')),
  product_id               TEXT NOT NULL REFERENCES products (id),
  grind                    TEXT NOT NULL DEFAULT 'whole_bean',
  bags_per_delivery        INTEGER NOT NULL DEFAULT 1 CHECK (bags_per_delivery BETWEEN 1 AND 6),
  status                   TEXT NOT NULL CHECK (status IN ('active', 'paused', 'past_due', 'cancelled')),
  coupon_code              TEXT,
  shipping_address         JSONB NOT NULL,
  current_period_start     TIMESTAMPTZ NOT NULL,
  current_period_end       TIMESTAMPTZ NOT NULL,
  next_renewal_at          TIMESTAMPTZ,
  pending_proration_cents  INTEGER NOT NULL DEFAULT 0,
  failed_renewal_count     INTEGER NOT NULL DEFAULT 0,
  paused_at                TIMESTAMPTZ,
  cancelled_at             TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The renewal job scans this index every few minutes.
CREATE INDEX subscriptions_due_idx ON subscriptions (next_renewal_at)
  WHERE status IN ('active', 'past_due') AND next_renewal_at IS NOT NULL;
CREATE INDEX subscriptions_email_idx ON subscriptions (email);

CREATE TABLE subscription_invoices (
  id               TEXT PRIMARY KEY,
  subscription_id  TEXT NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
  period_start     TIMESTAMPTZ NOT NULL,
  period_end       TIMESTAMPTZ NOT NULL,
  subtotal_cents   INTEGER NOT NULL,
  discount_cents   INTEGER NOT NULL DEFAULT 0,
  shipping_cents   INTEGER NOT NULL DEFAULT 0,
  proration_cents  INTEGER NOT NULL DEFAULT 0,
  total_cents      INTEGER NOT NULL CHECK (total_cents >= 0),
  currency         TEXT NOT NULL DEFAULT 'USD',
  status           TEXT NOT NULL CHECK (status IN ('open', 'paid', 'failed', 'void')),
  charge_id        TEXT,
  attempt_count    INTEGER NOT NULL DEFAULT 1,
  paid_at          TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, period_start)
);

CREATE INDEX subscription_invoices_charge_idx ON subscription_invoices (charge_id) WHERE charge_id IS NOT NULL;
