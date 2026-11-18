import { describe, expect, it } from 'vitest';
import { assertCents, formatCents, sumCents } from '../src/lib/money';

describe('money', () => {
  it('formats cents as US dollars', () => {
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(1995)).toBe('$19.95');
    expect(formatCents(123456)).toBe('$1,234.56');
  });

  it('sums cent amounts', () => {
    expect(sumCents([])).toBe(0);
    expect(sumCents([595, 1800, 1800])).toBe(4195);
  });

  it('rejects fractional or negative cents', () => {
    expect(assertCents(100)).toBe(100);
    expect(() => assertCents(10.5)).toThrow(RangeError);
    expect(() => assertCents(-1)).toThrow(RangeError);
  });
});
