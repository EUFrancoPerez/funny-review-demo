import { Router, type Response } from 'express';
import { z } from 'zod';
import type { CatalogRepository } from '../catalog/catalogRepository';
import { asyncHandler, NotFoundError } from '../lib/errors';
import {
  addItem,
  calculateTotals,
  MAX_QUANTITY_PER_ITEM,
  removeItem,
  updateQuantity,
  type Cart,
  type CartStore,
} from './cart';

const GrindSchema = z.enum(['whole_bean', 'espresso', 'filter', 'french_press']);

const AddItemBody = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_ITEM),
  grind: GrindSchema.default('whole_bean'),
});

const UpdateItemBody = z.object({
  quantity: z.number().int().min(0).max(MAX_QUANTITY_PER_ITEM),
  grind: GrindSchema,
});

export function cartRoutes(carts: CartStore, catalog: CatalogRepository): Router {
  const router = Router();

  async function respond(res: Response, cart: Cart): Promise<void> {
    const products = await catalog.getProductsByIds(cart.items.map((item) => item.productId));
    res.json({ cart, products, totals: calculateTotals(cart, products) });
  }

  router.get(
    '/cart/:cartId',
    asyncHandler(async (req, res) => {
      await respond(res, await carts.get(req.params.cartId!));
    }),
  );

  router.post(
    '/cart/:cartId/items',
    asyncHandler(async (req, res) => {
      const body = AddItemBody.parse(req.body);
      const product = await catalog.getProduct(body.productId);
      if (!product || !product.inStock) throw new NotFoundError('Product');

      const cart = addItem(await carts.get(req.params.cartId!), body);
      await carts.save(cart);
      await respond(res, cart);
    }),
  );

  router.patch(
    '/cart/:cartId/items/:productId',
    asyncHandler(async (req, res) => {
      const body = UpdateItemBody.parse(req.body);
      const current = await carts.get(req.params.cartId!);
      const cart = updateQuantity(current, req.params.productId!, body.grind, body.quantity);
      await carts.save(cart);
      await respond(res, cart);
    }),
  );

  router.delete(
    '/cart/:cartId/items/:productId',
    asyncHandler(async (req, res) => {
      const grind = GrindSchema.parse(req.query.grind ?? 'whole_bean');
      const cart = removeItem(await carts.get(req.params.cartId!), req.params.productId!, grind);
      await carts.save(cart);
      await respond(res, cart);
    }),
  );

  return router;
}
