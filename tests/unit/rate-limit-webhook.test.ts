import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { MemoryKV } from '@/lib/kv';
import { RateLimiter, fixedWindowIncrement } from '@/lib/security/rate-limit';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signPayload, signTimestamped, signatureHeaders, verifyPayload } from '@/lib/security/webhook-sig';
import { constantTimeEqual } from '@/lib/security/crypto';

const numRuns = 1000;

function clock(start = 0): { now: () => Date; advance: (ms: number) => void } {
  let current = start;
  return { now: () => new Date(current), advance: (ms) => { current += ms; } };
}

describe('rate limiting ([SEC-3], [CFG-6])', () => {
  it('allows up to the limit then blocks within the window', async () => {
    const kv = new MemoryKV();
    const time = clock();
    const limiter = new RateLimiter(kv, { limit: 3, windowSeconds: 60, now: time.now });
    expect((await limiter.check('login', 'ip1')).allowed).toBe(true);
    expect((await limiter.check('login', 'ip1')).allowed).toBe(true);
    const third = await limiter.check('login', 'ip1');
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
    const blocked = await limiter.check('login', 'ip1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.count).toBe(3);
    expect((await limiter.check('login', 'ip2')).allowed).toBe(true);
  });

  it('slides the window with the injected clock', async () => {
    const kv = new MemoryKV(() => time.now().getTime());
    const time = clock();
    const limiter = new RateLimiter(kv, { limit: 2, windowSeconds: 10, now: time.now });
    await limiter.check('api', 'x');
    time.advance(5000);
    await limiter.check('api', 'x');
    expect((await limiter.check('api', 'x')).allowed).toBe(false);
    time.advance(6000);
    expect((await limiter.check('api', 'x')).allowed).toBe(true);
  });

  it('defaults to the system clock and blocks when the limit is zero', async () => {
    const kv = new MemoryKV();
    const defaultClock = new RateLimiter(kv, { limit: 2, windowSeconds: 60 });
    expect((await defaultClock.check('s', 'i')).allowed).toBe(true);
    const zero = new RateLimiter(new MemoryKV(), { limit: 0, windowSeconds: 60, now: () => new Date(0) });
    const blocked = await zero.check('s', 'i');
    expect(blocked.allowed).toBe(false);
    expect(blocked.count).toBe(0);
    expect(blocked.resetAt).toBe(60_000);
  });

  it('supports reset and fixed-window increments', async () => {
    const kv = new MemoryKV();
    const limiter = new RateLimiter(kv, { limit: 1, windowSeconds: 60, now: () => new Date(0) });
    await limiter.check('s', 'i');
    await limiter.reset('s', 'i');
    expect((await limiter.check('s', 'i')).allowed).toBe(true);
    const first = await fixedWindowIncrement(kv, 'k', 2, 60, () => new Date(0));
    expect(first.count).toBe(1);
    expect((await fixedWindowIncrement(kv, 'k', 2, 60, () => new Date(0))).count).toBe(2);
    expect((await fixedWindowIncrement(kv, 'k', 2, 60, () => new Date(0))).allowed).toBe(false);
  });

  it('property: exactly limit requests pass per window', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 8 }), async (limit) => {
      const kv = new MemoryKV();
      const limiter = new RateLimiter(kv, { limit, windowSeconds: 60, now: () => new Date(0) });
      let allowed = 0;
      for (let i = 0; i < limit + 3; i += 1) {
        if ((await limiter.check('p', 'id')).allowed) allowed += 1;
      }
      expect(allowed).toBe(limit);
    }), { numRuns });
  });
});

describe('webhook signatures ([WHK-*], [SEC-10])', () => {
  it('signs and verifies an untimestamped payload', () => {
    const signature = signPayload('{"a":1}', 'secret');
    expect(signature.startsWith('sha256=')).toBe(true);
    expect(verifyPayload({ secret: 'secret', payload: '{"a":1}', signature }).ok).toBe(true);
    expect(verifyPayload({ secret: 'other', payload: '{"a":1}', signature }).reason).toBe('mismatch');
    expect(verifyPayload({ secret: 'secret', payload: '{"a":2}', signature }).ok).toBe(false);
    expect(verifyPayload({ secret: 'secret', payload: '{"a":1}', signature: 'md5:abc' }).reason).toBe('malformed-signature');
    expect(verifyPayload({ secret: 'secret', payload: '{"a":1}', signature: 'sha256=short' }).reason).toBe('mismatch');
  });

  it('enforces the timestamp tolerance', () => {
    const now = new Date('2024-01-01T00:00:00Z');
    const timestamp = Math.floor(now.getTime() / 1000);
    const payload = '{"event":"push"}';
    const signature = signTimestamped(payload, 'shh', timestamp);
    expect(verifyPayload({ secret: 'shh', payload, signature, timestampSeconds: timestamp, now: () => now }).ok).toBe(true);
    expect(verifyPayload({ secret: 'shh', payload, signature, timestampSeconds: timestamp, toleranceSeconds: 10, now: () => new Date(now.getTime() + 60_000) }).reason).toBe('stale-timestamp');
    expect(verifyPayload({ secret: 'shh', payload, signature, timestampSeconds: timestamp, toleranceSeconds: 10, now: () => new Date(now.getTime() - 60_000) }).reason).toBe('future-timestamp');
  });

  it('verifies timestamped signatures with the system clock and rejects mismatches', () => {
    const payload = '{"event":"release"}';
    const timestamp = Math.floor(Date.now() / 1000);
    const good = signTimestamped(payload, 'sec', timestamp);
    expect(verifyPayload({ secret: 'sec', payload, signature: good, timestampSeconds: timestamp }).reason).toBe('ok');
    expect(verifyPayload({ secret: 'sec', payload, signature: 'sha256=' + '0'.repeat(64), timestampSeconds: timestamp }).reason).toBe('mismatch');
  });

  it('builds header pairs and rejects empty secrets', () => {
    const headers = signatureHeaders('payload', 'secret', () => new Date(0));
    expect(headers[SIGNATURE_HEADER]).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(headers[TIMESTAMP_HEADER]).toBe('0');
    expect(() => signPayload('x', '')).toThrow(/secret/);
  });

  it('property: only the exact payload/secret pair verifies', () => {
    fc.assert(fc.property(fc.string({ maxLength: 80 }), fc.string({ maxLength: 80 }), fc.string({ minLength: 1, maxLength: 40 }), (payload, other, secret) => {
      const signature = signPayload(payload, secret);
      expect(verifyPayload({ secret, payload, signature }).ok).toBe(true);
      if (other !== payload) expect(verifyPayload({ secret, payload: other, signature }).ok).toBe(false);
    }), { numRuns });
  });

  it('compares signatures in constant time', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40 }), (value) => {
      expect(constantTimeEqual(value, value)).toBe(true);
      expect(constantTimeEqual(value, value + 'x')).toBe(false);
    }), { numRuns });
  });
});
