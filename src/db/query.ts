import pg from 'pg';
import { config } from '../config';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

/** Anything that can run a query: the pool, or a client checked out for a transaction. */
export interface Db {
  query<R extends pg.QueryResultRow>(text: string, params?: unknown[]): Promise<pg.QueryResult<R>>;
}

export async function query<R extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  db: Db = pool,
): Promise<R[]> {
  const result = await db.query<R>(sql, params);
  return result.rows;
}

export async function queryOne<R extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  db: Db = pool,
): Promise<R | null> {
  const rows = await query<R>(sql, params, db);
  return rows[0] ?? null;
}
