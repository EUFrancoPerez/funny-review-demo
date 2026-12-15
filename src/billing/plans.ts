import { addDays, addMonths } from '../lib/dates';

export type PlanId = 'weekly' | 'biweekly' | 'monthly';

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  interval: { unit: 'week' | 'month'; count: number };
  /** Percent off the shelf price of each bag. */
  discountPercent: number;
  freeShipping: boolean;
}

export const PLANS: Record<PlanId, Plan> = {
  weekly: {
    id: 'weekly',
    name: 'Weekly',
    tagline: 'A fresh bag every week, for the daily pour-over crowd.',
    interval: { unit: 'week', count: 1 },
    discountPercent: 15,
    freeShipping: true,
  },
  biweekly: {
    id: 'biweekly',
    name: 'Every two weeks',
    tagline: 'Our most popular rhythm for one or two coffee drinkers.',
    interval: { unit: 'week', count: 2 },
    discountPercent: 12,
    freeShipping: true,
  },
  monthly: {
    id: 'monthly',
    name: 'Monthly',
    tagline: 'One delivery a month. Stock up with extra bags.',
    interval: { unit: 'month', count: 1 },
    discountPercent: 10,
    freeShipping: false,
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export function isPlanId(value: string): value is PlanId {
  return Object.prototype.hasOwnProperty.call(PLANS, value);
}

export function getPlan(id: string): Plan {
  if (!isPlanId(id)) throw new Error(`Unknown plan: ${id}`);
  return PLANS[id];
}

export function nextPeriodEnd(plan: Plan, periodStart: Date): Date {
  return plan.interval.unit === 'week'
    ? addDays(periodStart, 7 * plan.interval.count)
    : addMonths(periodStart, plan.interval.count);
}
