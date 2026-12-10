import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/errors';
import { PaymentMethodIdSchema, ShippingAddressSchema } from '../lib/schemas';
import { checkout, type CheckoutDeps } from './checkoutService';

const CheckoutBody = z.object({
  cartId: z.string().min(1),
  email: z.string().email(),
  paymentMethodId: PaymentMethodIdSchema,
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
