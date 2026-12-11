import express, { Router } from 'express';
import { asyncHandler } from '../lib/errors';
import { SIGNATURE_HEADER, verifySignature, WebhookSignatureError } from '../payments/webhookSignature';
import { handleProviderEvent, ProviderEventSchema, type ProviderEventDeps } from './providerEvents';

/**
 * Must be mounted before `express.json()`: signature verification needs the exact raw bytes.
 */
export function webhookRoutes(deps: ProviderEventDeps & { webhookSecret: string }): Router {
  const router = Router();

  router.post(
    '/webhooks/paybridge',
    express.raw({ type: 'application/json', limit: '256kb' }),
    asyncHandler(async (req, res) => {
      const rawBody = req.body as Buffer;
      try {
        verifySignature(rawBody, req.header(SIGNATURE_HEADER), deps.webhookSecret);
      } catch (err) {
        if (!(err instanceof WebhookSignatureError)) throw err;
        deps.logger.warn('webhooks.rejected', { reason: err.message });
        res.status(400).json({ error: { code: 'invalid_signature', message: err.message } });
        return;
      }

      const event = ProviderEventSchema.parse(JSON.parse(rawBody.toString('utf8')));
      const outcome = await handleProviderEvent(deps, event);
      res.json({ received: true, outcome });
    }),
  );

  return router;
}
