import { Router } from 'express';
import { z } from 'zod';
import { PLAN_IDS, PLANS } from '../billing/plans';
import { priceSubscription } from '../billing/pricing';
import type { CatalogRepository } from '../catalog/catalogRepository';
import { asyncHandler, NotFoundError } from '../lib/errors';
import { GrindSchema, PaymentMethodIdSchema, ShippingAddressSchema } from '../lib/schemas';
import type { SubscriptionService } from './subscriptionService';

const PlanIdSchema = z.enum(['weekly', 'biweekly', 'monthly']);
const BagsSchema = z.number().int().min(1).max(6);

const CreateBody = z.object({
  email: z.string().email(),
  planId: PlanIdSchema,
  productId: z.string().min(1),
  grind: GrindSchema.default('whole_bean'),
  bagsPerDelivery: BagsSchema.default(1),
  paymentMethodId: PaymentMethodIdSchema,
  couponCode: z.string().trim().min(1).max(32).optional(),
  shippingAddress: ShippingAddressSchema,
});

const ChangeBody = z
  .object({ planId: PlanIdSchema.optional(), bagsPerDelivery: BagsSchema.optional(), grind: GrindSchema.optional() })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'Nothing to change');

const PlansQuery = z.object({
  productId: z.string().min(1),
  bags: z.coerce.number().int().min(1).max(6).default(1),
  coupon: z.string().optional(),
});

export function subscriptionRoutes(service: SubscriptionService, catalog: CatalogRepository): Router {
  const router = Router();

  router.get(
    '/plans',
    asyncHandler(async (req, res) => {
      const query = PlansQuery.parse(req.query);
      const product = await catalog.getProduct(query.productId);
      if (!product) throw new NotFoundError('Product');

      const plans = PLAN_IDS.map((id) => ({
        ...PLANS[id],
        price: priceSubscription({ plan: PLANS[id], product, bagsPerDelivery: query.bags, couponCode: query.coupon }),
      }));
      res.json({ plans });
    }),
  );

  router.post(
    '/subscriptions',
    asyncHandler(async (req, res) => {
      const subscription = await service.create(CreateBody.parse(req.body));
      res.status(201).json({ subscription });
    }),
  );

  router.get(
    '/subscriptions/:id',
    asyncHandler(async (req, res) => {
      res.json({ subscription: await service.get(req.params.id!) });
    }),
  );

  router.patch(
    '/subscriptions/:id',
    asyncHandler(async (req, res) => {
      res.json({ subscription: await service.change(req.params.id!, ChangeBody.parse(req.body)) });
    }),
  );

  for (const action of ['pause', 'resume', 'cancel'] as const) {
    router.post(
      `/subscriptions/:id/${action}`,
      asyncHandler(async (req, res) => {
        res.json({ subscription: await service[action](req.params.id!) });
      }),
    );
  }

  router.get(
    '/subscriptions/:id/invoices',
    asyncHandler(async (req, res) => {
      res.json({ invoices: await service.listInvoices(req.params.id!) });
    }),
  );

  return router;
}
