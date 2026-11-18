import { pool, query, queryOne, type Db } from '../db/query';

export type Roast = 'light' | 'medium' | 'dark';

export interface Product {
  id: string;
  sku: string;
  name: string;
  origin: string;
  roast: Roast;
  tastingNotes: string[];
  priceCents: number;
  weightGrams: number;
  inStock: boolean;
}

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  origin: string;
  roast: Roast;
  tasting_notes: string[];
  price_cents: number;
  weight_grams: number;
  in_stock: boolean;
}

const COLUMNS = 'id, sku, name, origin, roast, tasting_notes, price_cents, weight_grams, in_stock';

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    origin: row.origin,
    roast: row.roast,
    tastingNotes: row.tasting_notes,
    priceCents: row.price_cents,
    weightGrams: row.weight_grams,
    inStock: row.in_stock,
  };
}

export interface CatalogRepository {
  listProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | null>;
  getProductsByIds(ids: string[]): Promise<Product[]>;
}

export function createCatalogRepository(db: Db = pool): CatalogRepository {
  return {
    async listProducts() {
      const rows = await query<ProductRow>(
        `SELECT ${COLUMNS} FROM products WHERE in_stock ORDER BY name`,
        [],
        db,
      );
      return rows.map(toProduct);
    },

    async getProduct(id) {
      const row = await queryOne<ProductRow>(`SELECT ${COLUMNS} FROM products WHERE id = $1`, [id], db);
      return row ? toProduct(row) : null;
    },

    async getProductsByIds(ids) {
      if (ids.length === 0) return [];
      const rows = await query<ProductRow>(
        `SELECT ${COLUMNS} FROM products WHERE id = ANY($1::text[])`,
        [ids],
        db,
      );
      return rows.map(toProduct);
    },
  };
}
