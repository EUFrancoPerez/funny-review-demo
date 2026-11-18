import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/errors';
import { checkout, type CheckoutDeps } from './checkout';

const ShippingAddressSchema = z.object({
  name: z.string().min(1).max(120),
  line1: z.string().min(1).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(1).max(100),
  region: z.string().min(2).max(100),
  postalCode: z.string().min(3).max(12),
  country: z.literal('US'),
});

const CheckoutBody = z.object({
  cartId: z.string().min(1),
  email: z.string().email(),
  paymentMethodId: z.string().startsWith('pm_'),
  shippingAddress: ShippingAddressSchema,
});

export function checkoutRoutes(deps: CheckoutDeps): Router {
  const router = Router();

  router.post(
    '/checkout',
    asyncHandler(async (req, res) => {
      const input = CheckoutBody.parse(req.body);
      const order = await checkout(deps, input);
      res.status(201).json({ order });
    }),
  );

  return router;
}
