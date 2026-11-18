CREATE TABLE orders (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL,
  status            TEXT NOT NULL
                    CHECK (status IN ('pending', 'paid', 'payment_failed', 'shipped', 'cancelled')),
  subtotal_cents    INTEGER NOT NULL,
  shipping_cents    INTEGER NOT NULL,
  total_cents       INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'USD',
  charge_id         TEXT,
  shipping_address  JSONB NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  order_id    TEXT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id  TEXT NOT NULL REFERENCES products (id),
  grind       TEXT NOT NULL DEFAULT 'whole_bean',
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_cents  INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id, grind)
);

CREATE INDEX orders_email_idx ON orders (email);
CREATE UNIQUE INDEX orders_charge_id_idx ON orders (charge_id) WHERE charge_id IS NOT NULL;
