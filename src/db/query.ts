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

/** Maps a snake_case row onto its camelCase model, e.g. `period_start` -> `periodStart`. */
export function camelizeRow<T>(row: object): T {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase()), value]),
  ) as T;
}

/**
 * Runs `fn` inside BEGIN/COMMIT on a dedicated client. Any throw rolls the transaction back
 * and is re-thrown to the caller.
 */
export async function withTransaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
