export type Currency = 'USD';

export function formatCents(cents: number, currency: Currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export function sumCents(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** `percent`% of `cents`, rounded half-up to a whole cent. */
export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

export function assertCents(value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`Expected a non-negative integer amount in cents, got ${value}`);
  }
  return value;
}
