export interface FeatureFlags {
  /** Subscription API, renewal job and the storefront subscription UI. */
  subscriptions: boolean;
  /** Accept coupon codes on new subscriptions. */
  subscriptionCoupons: boolean;
}

const TRUTHY = new Set(['1', 'true', 'yes', 'on']);

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return TRUTHY.has(value.trim().toLowerCase());
}

export function loadFeatureFlags(env: NodeJS.ProcessEnv = process.env): FeatureFlags {
  return {
    subscriptions: flag(env.FEATURE_SUBSCRIPTIONS, false),
    subscriptionCoupons: flag(env.FEATURE_SUBSCRIPTION_COUPONS, true),
  };
}
