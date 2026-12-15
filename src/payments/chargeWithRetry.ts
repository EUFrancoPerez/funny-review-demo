import { logger as rootLogger, type Logger } from '../lib/logger';
import {
  ProviderError,
  ProviderTimeoutError,
  ProviderUnavailableError,
  type Charge,
  type ChargeRequest,
  type PaymentProvider,
  type RequestOptions,
} from './provider';

export interface RetryPolicy {
  /** Total attempts, including the first one. */
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  /** Per-attempt HTTP timeout. */
  timeoutMs: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 4,
  baseDelayMs: 250,
  maxDelayMs: 4_000,
  timeoutMs: 8_000,
};

export interface ChargeWithRetryOptions extends RequestOptions {
  policy?: Partial<RetryPolicy>;
  logger?: Logger;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export class ChargeRetriesExhaustedError extends Error {
  constructor(
    readonly attempts: number,
    readonly lastError: unknown,
  ) {
    super(`Charge failed after ${attempts} attempts: ${describeError(lastError)}`);
    this.name = 'ChargeRetriesExhaustedError';
  }
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Charges through PayBridge, retrying transient failures (timeouts, 5xx, rate limiting)
 * with exponential backoff and full jitter. Card declines and other 4xx responses are
 * surfaced to the caller immediately.
 */
export async function chargeWithRetry(
  provider: PaymentProvider,
  request: ChargeRequest,
  options: ChargeWithRetryOptions = {},
): Promise<Charge> {
  const { policy: overrides, logger = rootLogger, sleep = defaultSleep, random = Math.random, ...requestOptions } = options;
  const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, ...overrides };

  try {
    return await provider.charge(request, { timeoutMs: policy.timeoutMs, ...requestOptions });
  } catch (err) {
    if (!isTransientChargeError(err) || policy.maxAttempts <= 1) throw err;
    logger.warn('payments.charge.transient_failure', { attempt: 1, error: describeError(err) });
    return retryCharge(provider, request, policy, { logger, sleep, random }, err);
  }
}

async function retryCharge(
  provider: PaymentProvider,
  request: ChargeRequest,
  policy: RetryPolicy,
  deps: { logger: Logger; sleep: (ms: number) => Promise<void>; random: () => number },
  firstError: unknown,
): Promise<Charge> {
  let lastError = firstError;

  for (let attempt = 2; attempt <= policy.maxAttempts; attempt++) {
    await deps.sleep(backoffDelay(attempt - 1, policy, deps.random));
    try {
      const charge = await provider.charge(request, { timeoutMs: policy.timeoutMs });
      deps.logger.info('payments.charge.recovered', { attempt, chargeId: charge.id });
      return charge;
    } catch (err) {
      if (!isTransientChargeError(err)) throw err;
      lastError = err;
      deps.logger.warn('payments.charge.transient_failure', { attempt, error: describeError(err) });
    }
  }

  throw new ChargeRetriesExhaustedError(policy.maxAttempts, lastError);
}

/** Full-jitter backoff: a random delay in [0, min(maxDelayMs, baseDelayMs * 2^(retry - 1))]. */
export function backoffDelay(
  retry: number,
  policy: Pick<RetryPolicy, 'baseDelayMs' | 'maxDelayMs'>,
  random: () => number = Math.random,
): number {
  const ceiling = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (retry - 1));
  return Math.round(random() * ceiling);
}

export function isTransientChargeError(err: unknown): boolean {
  if (err instanceof ProviderTimeoutError || err instanceof ProviderUnavailableError) return true;
  if (err instanceof ProviderError) return err.code === 'rate_limited' || err.status >= 500;
  return false;
}

function describeError(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}
