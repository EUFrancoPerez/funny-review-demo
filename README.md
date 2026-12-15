> ⚠️ **Demo repository for [Funny Review](https://github.com/EUFrancoPerez/funny-review).** Brewly is not a real shop. The `feat/subscriptions` pull request was written to look like a large AI-generated PR and **intentionally contains a payment bug** so that Funny Review's replay can surface it as a "plot twist". Do not use this code.

# Brewly

Small-batch coffee beans, roasted to order and delivered.

This repo holds the Brewly shop: an Express API (`src/`) backed by Postgres, and a
small React storefront (`web/`). Payments go through PayBridge.

## Getting started

```sh
# export the variables below (or put them in .env)
npm install
npm run migrate             # applies src/db/migrations/*.sql in order
npm run dev                 # API on :3000
npm run dev:web             # storefront on :5173, proxies /api to :3000
```

| Variable            | Default                                          |
| ------------------- | ------------------------------------------------ |
| `DATABASE_URL`      | `postgres://brewly:brewly@localhost:5432/brewly` |
| `PAYBRIDGE_API_URL` | `https://api.paybridge.example/v1`               |
| `PAYBRIDGE_API_KEY` | `pb_test_local`                                  |
| `PUBLIC_URL`        | `http://localhost:5173`                          |

## Layout

```
src/
  catalog/    products and the /api/products routes
  cart/       cart math (pure) + in-memory cart store
  checkout/   one-off checkout: order + single PayBridge charge
  orders/     orders repository
  payments/   PayBridge client
  db/         query helper and SQL migrations
web/src/      storefront pages (Catalog, Cart, Checkout)
tests/        vitest suites
```

## Conventions

- Money is always integer cents (`priceCents`, `totalCents`). Format only at the edges.
- Every PayBridge charge carries an idempotency key derived from the thing being paid for
  (`order_<id>`), so a resubmitted checkout never charges twice.
- Route handlers validate input with zod and throw `HttpError`s; `errorHandler` turns them
  into JSON responses.

## Tests

```sh
npm test
```
