/**
 * Unit proof for the crypto primitives behind [SEC-2], [SEC-3], [SEC-10]:
 * RFC 6238 TOTP vectors, a PBKDF2-HMAC-SHA512 known-answer test, base32
 * round-trips, single-use recovery codes and the CSRF decision table.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { base32Decode, base32Encode, generateTotpSecret, hotp, totpAt, totpUri, verifyTotp } from '@/lib/auth/totp';
import { deriveKey, hashPassword, needsRehash, parsePasswordHash, PBKDF2_ITERATIONS, PBKDF2_SALT_BYTES, verifyPassword } from '@/lib/auth/password';
import { generateRecoveryCodes, hashRecoveryCode, parseRecoveryHashes, RECOVERY_CODE_COUNT, redeemRecoveryCode } from '@/lib/auth/recovery';
import { checkCsrf, csrfTokenMatches, isSafeMethod } from '@/lib/auth/csrf';
import { hashPassword as hashPasswordAgain } from '@/lib/auth/password';

/** RFC 6238 Appendix B secrets and expected 8-digit values. */
const RFC_SECRET_SHA1 = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
const RFC_VECTORS_SHA1: ReadonlyArray<{ time: number; code: string }> = [
  { time: 59, code: '94287082' },
  { time: 1111111109, code: '07081804' },
  { time: 1111111111, code: '14050471' },
  { time: 1234567890, code: '89005924' },
  { time: 2000000000, code: '69279037' },
  { time: 20000000000, code: '65353130' },
];

describe('SEC-2: RFC 6238 TOTP', () => {
  it('matches every published SHA-1 test vector', () => {
    for (const vector of RFC_VECTORS_SHA1) {
      expect(hotp(base32Decode(RFC_SECRET_SHA1), Math.floor(vector.time / 30), 8)).toBe(vector.code);
    }
  });

  it('produces 6-digit codes for the same counters', () => {
    const code = hotp(base32Decode(RFC_SECRET_SHA1), Math.floor(59 / 30));
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(code).toBe('287082');
  });

  it('accepts the current step and the +/-1 step drift window only', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const current = totpAt(secret, now);
    expect(verifyTotp(secret, current, now).valid).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, now - 30_000), now).valid).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, now + 30_000), now).valid).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, now - 90_000), now).valid).toBe(false);
    expect(verifyTotp(secret, totpAt(secret, now + 90_000), now).valid).toBe(false);
  });

  it('rejects malformed codes and reports the matched step for replay tracking', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    expect(verifyTotp(secret, '12345', now)).toEqual({ valid: false, step: null });
    expect(verifyTotp(secret, 'abcdef', now)).toEqual({ valid: false, step: null });
    const matched = verifyTotp(secret, totpAt(secret, now), now);
    expect(matched.step).toBe(Math.floor(now / 1000 / 30));
  });

  it('round-trips base32 and rejects invalid characters', () => {
    const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
    expect(() => base32Decode('1IL0')).toThrow();
    expect(generateTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('builds an otpauth URI an authenticator app can parse', () => {
    const uri = totpUri('JBSWY3DPEHPK3PXP', 'owner@example.test', 'Atelier Foundry');
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    const params = new URL(uri.replace('otpauth://totp/', 'https://otpauth/')).searchParams;
    expect(params.get('secret')).toBe('JBSWY3DPEHPK3PXP');
    expect(params.get('digits')).toBe('6');
    expect(params.get('period')).toBe('30');
    expect(params.get('issuer')).toBe('Atelier Foundry');
  });
});

describe('SEC-2: PBKDF2-HMAC-SHA512 known answers', () => {
  it('derives the published PBKDF2-HMAC-SHA512 vector (1 iteration, ASCII password)', async () => {
    // Reference vector: PBKDF2-HMAC-SHA512("password", "salt", 1, 64).
    const key = await deriveKey('password', Buffer.from('salt', 'utf8'), 1, 64);
    expect(key.toString('hex')).toBe(
      '867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252' +
        'c02d470a285a0501bad999bfe943c08f050235d7d68b1da55e63f73b60a57fce',
    );
  });

  it('uses 210,000 iterations and a 16-byte salt in the stored format', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(stored.startsWith('pbkdf2-sha512$' + PBKDF2_ITERATIONS + '$')).toBe(true);
    const parsed = parsePasswordHash(stored);
    expect(parsed).not.toBeNull();
    expect(parsed!.salt.length).toBe(PBKDF2_SALT_BYTES);
    expect(parsed!.key.length).toBe(64);
  });

  it('verifies the right password, rejects the wrong one, and salts differ', async () => {
    const first = await hashPassword('s3cret-passphrase');
    const second = await hashPassword('s3cret-passphrase');
    expect(first).not.toBe(second);
    expect(await verifyPassword('s3cret-passphrase', first)).toBe(true);
    expect(await verifyPassword('s3cret-passphrasE', first)).toBe(false);
    expect(await verifyPassword('s3cret-passphrase', 'not-a-hash')).toBe(false);
    expect(await hashPasswordAgain('s3cret-passphrase') === first).toBe(false);
  });

  it('flags a stored hash under the current cost for rehashing', async () => {
    const weak = ['pbkdf2-sha512', '1000', Buffer.alloc(16, 3).toString('base64url'), Buffer.alloc(64, 4).toString('base64url')].join('$');
    expect(needsRehash(weak)).toBe(true);
    expect(needsRehash('garbage')).toBe(true);
    expect(needsRehash(await hashPassword('stronger-password'))).toBe(false);
  });

  it('rejects a salt of the wrong width', async () => {
    await expect(hashPassword('password', Buffer.alloc(8))).rejects.toThrow(RangeError);
  });
});

describe('SEC-2: single-use recovery codes', () => {
  it('issues eight unique codes and stores only hashes', () => {
    const { plaintext, hashes } = generateRecoveryCodes();
    expect(plaintext).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(plaintext).size).toBe(RECOVERY_CODE_COUNT);
    for (const hash of hashes) expect(hash).toMatch(/^[0-9a-f]{64}$/);
    for (const code of plaintext) expect(hashes).toContain(hashRecoveryCode(code));
  });

  it('burns a code on redemption so it cannot be reused', () => {
    const { plaintext, hashes } = generateRecoveryCodes();
    const code = plaintext[2]!;
    const first = redeemRecoveryCode(hashes, code);
    expect(first.matched).toBe(true);
    expect(first.remaining).toHaveLength(RECOVERY_CODE_COUNT - 1);
    const second = redeemRecoveryCode(first.remaining, code);
    expect(second.matched).toBe(false);
    expect(second.remaining).toHaveLength(RECOVERY_CODE_COUNT - 1);
  });

  it('accepts lowercase input but not a different code', () => {
    const { plaintext, hashes } = generateRecoveryCodes();
    expect(redeemRecoveryCode(hashes, plaintext[0]!.toLowerCase()).matched).toBe(true);
    expect(redeemRecoveryCode(hashes, 'ZZZZZZZZZZ').matched).toBe(false);
    expect(redeemRecoveryCode([], plaintext[0]!).matched).toBe(false);
  });

  it('tolerates a corrupt stored blob', () => {
    expect(parseRecoveryHashes('{not json')).toEqual([]);
    expect(parseRecoveryHashes('{"a":1}')).toEqual([]);
    expect(parseRecoveryHashes(JSON.stringify(['nothex', createHash('sha256').update('x').digest('hex')]))).toHaveLength(1);
  });
});

describe('SEC-4: CSRF decision table', () => {
  const host = 'admin.example.test';
  const baseHeaders = { host, origin: 'https://' + host, 'x-requested-with': 'XMLHttpRequest' };

  it('exempts safe methods', () => {
    expect(isSafeMethod('GET')).toBe(true);
    expect(isSafeMethod('head')).toBe(true);
    expect(isSafeMethod('POST')).toBe(false);
    expect(checkCsrf({ method: 'GET', headers: {} })).toEqual({ ok: true, reason: 'safe_method' });
  });

  it('accepts a same-origin request with the required header', () => {
    expect(checkCsrf({ method: 'POST', headers: baseHeaders })).toEqual({ ok: true, reason: 'passed' });
  });

  it('falls back to the Referer when Origin is absent', () => {
    const headers = { host, referer: 'https://' + host + '/admin/login', 'x-requested-with': 'XMLHttpRequest' };
    expect(checkCsrf({ method: 'POST', headers }).ok).toBe(true);
  });

  it('rejects a cross-origin request, a missing origin and a missing header', () => {
    expect(checkCsrf({ method: 'POST', headers: { ...baseHeaders, origin: 'https://evil.test' } }).reason).toBe('origin_mismatch');
    expect(checkCsrf({ method: 'POST', headers: { host, 'x-requested-with': 'XMLHttpRequest' } }).reason).toBe('missing_origin');
    expect(checkCsrf({ method: 'POST', headers: { ...baseHeaders, 'x-requested-with': '' } }).reason).toBe('missing_requested_with');
    expect(checkCsrf({ method: 'DELETE', headers: { ...baseHeaders, 'x-requested-with': 'fetch' } }).reason).toBe('missing_requested_with');
  });

  it('enforces the double-submit token when the session carries one', () => {
    expect(checkCsrf({ method: 'POST', headers: baseHeaders, sessionCsrfToken: 'tok' }).reason).toBe('missing_csrf_token');
    expect(checkCsrf({ method: 'POST', headers: { ...baseHeaders, 'x-csrf-token': 'wrong' }, sessionCsrfToken: 'tok' }).reason).toBe('csrf_token_mismatch');
    expect(checkCsrf({ method: 'POST', headers: { ...baseHeaders, 'x-csrf-token': 'tok' }, sessionCsrfToken: 'tok' }).ok).toBe(true);
  });

  it('exempts bearer-token requests from the cookie CSRF policy', () => {
    expect(checkCsrf({ method: 'POST', headers: {}, bearerAuth: true })).toEqual({ ok: true, reason: 'bearer_token' });
  });

  it('compares CSRF tokens in constant time and rejects empties', () => {
    expect(csrfTokenMatches('abc', 'abc')).toBe(true);
    expect(csrfTokenMatches('abc', 'abd')).toBe(false);
    expect(csrfTokenMatches('abc', '')).toBe(false);
    expect(csrfTokenMatches('', '')).toBe(false);
    expect(csrfTokenMatches('short', 'much-longer-token')).toBe(false);
  });
});
