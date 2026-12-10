/**
 * Thin client for the PayBridge REST API. Only the endpoints Brewly uses are wrapped.
 * Amounts are integer cents; PayBridge calls them `amount`.
 */

export interface ChargeRequest {
  amountCents: number;
  currency: string;
  paymentMethodId: string;
  description: string;
  metadata?: Record<string, string>;
}

export type ChargeStatus = 'succeeded' | 'pending' | 'failed';

export interface Charge {
  id: string;
  status: ChargeStatus;
  amountCents: number;
  currency: string;
  createdAt: string;
  failureCode?: string;
}

export interface RequestOptions {
  /**
   * PayBridge executes a request at most once per idempotency key. Repeating a request
   * with the same key within 24h returns the original response instead of a new charge.
   */
  idempotencyKey?: string;
  /** Abort the HTTP request after this many milliseconds. */
  timeoutMs?: number;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export class CardDeclinedError extends ProviderError {
  constructor(
    message: string,
    readonly declineCode: string,
  ) {
    super(message, 402, 'card_declined');
    this.name = 'CardDeclinedError';
  }
}

export class ProviderTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`PayBridge did not respond within ${timeoutMs}ms`);
    this.name = 'ProviderTimeoutError';
  }
}

/** PayBridge could not be reached, or answered 502/503/504. */
export class ProviderUnavailableError extends ProviderError {
  constructor(message: string, status = 503) {
    super(message, status, 'unavailable');
    this.name = 'ProviderUnavailableError';
  }
}

export interface PaymentProvider {
  charge(request: ChargeRequest, options?: RequestOptions): Promise<Charge>;
  getCharge(chargeId: string): Promise<Charge>;
}

interface PayBridgeChargeBody {
  id: string;
  status: ChargeStatus;
  amount: number;
  currency: string;
  created: number;
  failure_code?: string;
}

interface PayBridgeErrorBody {
  error?: { type?: string; code?: string; decline_code?: string; message?: string };
}

const DEFAULT_TIMEOUT_MS = 15_000;

export interface PayBridgeClientOptions {
  apiUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
}

export class PayBridgeClient implements PaymentProvider {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: PayBridgeClientOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async charge(request: ChargeRequest, options: RequestOptions = {}): Promise<Charge> {
    const body = await this.send<PayBridgeChargeBody>(
      'POST',
      '/charges',
      {
        amount: request.amountCents,
        currency: request.currency.toLowerCase(),
        payment_method: request.paymentMethodId,
        description: request.description,
        metadata: request.metadata ?? {},
      },
      options,
    );
    return toCharge(body);
  }

  async getCharge(chargeId: string): Promise<Charge> {
    const body = await this.send<PayBridgeChargeBody>('GET', `/charges/${encodeURIComponent(chargeId)}`);
    return toCharge(body);
  }

  private async send<T>(method: 'GET' | 'POST', path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      authorization: `Bearer ${this.options.apiKey}`,
      accept: 'application/json',
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;

    try {
      const res = await this.fetchImpl(`${this.options.apiUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as T & PayBridgeErrorBody;
      if (!res.ok) throw toProviderError(res.status, json);
      return json;
    } catch (err) {
      if (controller.signal.aborted) throw new ProviderTimeoutError(timeoutMs);
      if (err instanceof TypeError) throw new ProviderUnavailableError(`PayBridge unreachable: ${err.message}`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

function toCharge(body: PayBridgeChargeBody): Charge {
  return {
    id: body.id,
    status: body.status,
    amountCents: body.amount,
    currency: body.currency.toUpperCase(),
    createdAt: new Date(body.created * 1000).toISOString(),
    failureCode: body.failure_code,
  };
}

function toProviderError(status: number, body: PayBridgeErrorBody): ProviderError {
  const message = body.error?.message ?? `PayBridge request failed with ${status}`;
  if (body.error?.type === 'card_error') {
    return new CardDeclinedError(message, body.error.decline_code ?? 'generic_decline');
  }
  if (status === 502 || status === 503 || status === 504) {
    return new ProviderUnavailableError(message, status);
  }
  if (status === 429) {
    return new ProviderError(message, status, 'rate_limited');
  }
  return new ProviderError(message, status, body.error?.code ?? 'api_error');
}
