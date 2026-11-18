import { randomBytes } from 'node:crypto';

/** Short, URL-safe, prefixed identifiers, e.g. `ord_Zk3x9QmT2bVw`. */
export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString('base64url')}`;
}
