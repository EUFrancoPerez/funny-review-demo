# Coffee subscriptions

Status: behind `FEATURE_SUBSCRIPTIONS` (off by default).

## What customers get

- Weekly (15% off, free shipping), every two weeks (12% off, free shipping) or monthly (10% off,
  standard shipping rules), 1 to 6 bags of one coffee per delivery, any grind.
- Pause, resume, cancel, or change plan / bag count at any time from `#/subscription/:id`.
- Coupons (`FIRSTBREW`, `WELCOME5`, `BARISTA10`) apply after the plan discount, for a limited
  number of billing cycles.

## Data model

`subscriptions` holds the current period and `next_renewal_at`. `subscription_invoices` has one
row per (subscription, period_start), enforced by a unique constraint, so a period can only be
invoiced once. Re-opening an unpaid invoice bumps `attempt_count`.

## Billing flow

1. `POST /api/subscriptions` creates the subscription with `next_renewal_at = now()`.
2. `renewSubscriptions` runs every 5 minutes in the API process and picks up due subscriptions.
3. For each one it prices the period, adds any pending proration, opens the invoice and charges
   the saved payment method through `chargeWithRetry`.
4. On success the invoice is marked paid, the subscription advances one period and a receipt
   is emailed. `pending` charges are finished by the webhook.
5. On a decline (or when retries are exhausted) the subscription goes `past_due` and is retried
   after 1 and then 3 days; the third failure cancels it.

### Retries

`chargeWithRetry` wraps `PayBridgeClient.charge`. Timeouts, 5xx responses and 429s are treated
as transient and retried, up to 4 attempts, with exponential backoff and full jitter. Declines
and other 4xx are never retried. Checkout uses the same wrapper.

Idempotency keys: `order_<orderId>` for checkout, `invoice_<invoiceId>_<attempt>` for renewals.

### Plan changes and proration

Changes apply immediately. The unused part of the current period is credited at the old price
and charged at the new one; the net goes into `pending_proration_cents` and is added to the
next invoice (never below zero).

## Webhooks

`POST /webhooks/paybridge` verifies `PayBridge-Signature` (HMAC-SHA256 over
`<timestamp>.<raw body>`, 5 minute tolerance) and handles `payment_succeeded` and
`payment_failed`, matched to an order or invoice through charge metadata. Redeliveries are safe.

## Rollout

Run migration 003 with the flag off, set `PAYBRIDGE_WEBHOOK_SECRET` and register the webhook in
PayBridge, then enable `FEATURE_SUBSCRIPTIONS`.
