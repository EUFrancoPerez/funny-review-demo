CREATE TABLE products (
  id             TEXT PRIMARY KEY,
  sku            TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  origin         TEXT NOT NULL,
  roast          TEXT NOT NULL CHECK (roast IN ('light', 'medium', 'dark')),
  tasting_notes  TEXT[] NOT NULL DEFAULT '{}',
  price_cents    INTEGER NOT NULL CHECK (price_cents > 0),
  weight_grams   INTEGER NOT NULL DEFAULT 340,
  in_stock       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX products_in_stock_idx ON products (name) WHERE in_stock;
