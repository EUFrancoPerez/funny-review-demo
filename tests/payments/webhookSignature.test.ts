import { describe, expect, it } from 'vitest';
import { signPayload, verifySignature, WebhookSignatureError } from '../../src/payments/webhookSignature';

const secret = 'whsec_test_5f2c8a';
const payload = JSON.stringify({ id: 'evt_1', type: 'payment_succeeded', created: 1765800000 });
const timestamp = 1765800000;
const now = () => timestamp * 1000;

describe('webhook signatures', () => {
  it('accepts a payload signed with the shared secret', () => {
    const header = signPayload(payload, secret, timestamp);
    expect(() => verifySignature(payload, header, secret, { now })).not.toThrow();
    expect(() => verifySignature(Buffer.from(payload), header, secret, { now })).not.toThrow();
  });

  it('rejects a tampered body', () => {
    const header = signPayload(payload, secret, timestamp);
    const tampered = payload.replace('payment_succeeded', 'payment_failed');
    expect(() => verifySignature(tampered, header, secret, { now })).toThrow('Signature mismatch');
  });

  it('rejects a signature made with another secret', () => {
    const header = signPayload(payload, 'whsec_other', timestamp);
    expect(() => verifySignature(payload, header, secret, { now })).toThrow(WebhookSignatureError);
  });

  it('rejects stale deliveries outside the tolerance window', () => {
    const header = signPayload(payload, secret, timestamp - 301);
    expect(() => verifySignature(payload, header, secret, { now })).toThrow('outside tolerance');
    expect(() => verifySignature(payload, header, secret, { now, toleranceSeconds: 600 })).not.toThrow();
  });

  it('rejects missing or malformed headers', () => {
    expect(() => verifySignature(payload, undefined, secret, { now })).toThrow('Missing signature header');
    expect(() => verifySignature(payload, 'v1=abc', secret, { now })).toThrow('Malformed signature header');
    expect(() => verifySignature(payload, `t=${timestamp},v1=zz`, secret, { now })).toThrow('Signature mismatch');
  });
});
