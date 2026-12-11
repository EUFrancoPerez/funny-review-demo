import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * PayBridge signs webhook deliveries with HMAC-SHA256 over `${timestamp}.${rawBody}` and
 * sends `PayBridge-Signature: t=<unix seconds>,v1=<hex digest>`.
 */
export const SIGNATURE_HEADER = 'paybridge-signature';
export const DEFAULT_TOLERANCE_SECONDS = 300;

export class WebhookSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebhookSignatureError';
  }
}

function digest(payload: string, secret: string, timestamp: number): string {
  return createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
}

export function signPayload(payload: string, secret: string, timestamp: number): string {
  return `t=${timestamp},v1=${digest(payload, secret, timestamp)}`;
}

export interface VerifyOptions {
  toleranceSeconds?: number;
  now?: () => number;
}

export function verifySignature(
  payload: string | Buffer,
  header: string | undefined,
  secret: string,
  options: VerifyOptions = {},
): void {
  if (!header) throw new WebhookSignatureError('Missing signature header');

  const parts = new Map(header.split(',').map((part) => part.trim().split('=', 2) as [string, string]));
  const timestamp = Number(parts.get('t'));
  const signature = parts.get('v1');
  if (!Number.isInteger(timestamp) || !signature) {
    throw new WebhookSignatureError('Malformed signature header');
  }

  const nowSeconds = Math.floor((options.now?.() ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestamp) > (options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS)) {
    throw new WebhookSignatureError('Signature timestamp outside tolerance');
  }

  const body = typeof payload === 'string' ? payload : payload.toString('utf8');
  const expected = Buffer.from(digest(body, secret, timestamp), 'hex');
  const actual = Buffer.from(signature, 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new WebhookSignatureError('Signature mismatch');
  }
}
