import { Router } from 'express';
import { asyncHandler, NotFoundError } from '../lib/errors';
import type { CatalogRepository } from './catalogRepository';

export function catalogRoutes(catalog: CatalogRepository): Router {
  const router = Router();

  router.get(
    '/products',
    asyncHandler(async (_req, res) => {
      res.json({ products: await catalog.listProducts() });
    }),
  );

  router.get(
    '/products/:id',
    asyncHandler(async (req, res) => {
      const product = await catalog.getProduct(req.params.id!);
      if (!product) throw new NotFoundError('Product');
      res.json({ product });
    }),
  );

  return router;
}
