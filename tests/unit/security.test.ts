import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BASE_CSP, buildCsp, documentCsp, headersForPath, isPrivatePath, securityHeaders,
} from '@/lib/security/headers';
import { encrypt, decrypt, isEnvelope, rotateEnvelope, constantTimeEqual, randomToken, sha256, hmacSha256, blindIndex, dailySalt, ENVELOPE_PREFIX } from '@/lib/security/crypto';
import { ConfigValidationError, DEV_ENCRYPTION_KEY_HEX, formatZodIssues } from '@/lib/config';
import { z } from 'zod';

const numRuns = 1000;

describe('CFG-2: ConfigValidationError shape', () => {
  it('formats errors with and without a variable name', () => {
    expect(new ConfigValidationError('FOO', ['bad']).message).toBe('Invalid configuration: FOO: bad');
    expect(new ConfigValidationError(null, ['bad', 'worse']).message).toBe('Invalid configuration: bad; worse');
    expect(new ConfigValidationError('FOO', ['bad']).variable).toBe('FOO');
    const schema = z.object({ BAR: z.number() });
    const parsed = schema.safeParse({ BAR: 'not-a-number' });
    if (parsed.success) throw new Error('expected failure');
    const formatted = formatZodIssues(parsed.error);
    expect(formatted.variable).toBe('BAR');
    expect(formatted.issues[0]).toContain('BAR');
  });
});

describe('SEC-1: security headers and CSP', () => {
  it('emits the exact required directive set', () => {
    const csp = buildCsp();
    for (const directive of ['default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'object-src', 'frame-src', 'frame-ancestors', 'base-uri', 'form-action']) {
      expect(csp).toContain(directive);
    }
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(Object.keys(BASE_CSP)).toHaveLength(11);
  });

  it('supports nonce, extra connect-src and upgrade-insecure-requests', () => {
    const csp = buildCsp({ nonce: 'abc123', connectSrc: ['https://api.example.com'], upgradeInsecure: true });
    expect(csp).toContain("'nonce-abc123'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain('https://api.example.com');
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('emits a strict document CSP with no unsafe-inline anywhere ([AUD-SEC-2])', () => {
    const csp = documentCsp('nonce-1');
    expect(csp).toContain("script-src 'self' 'nonce-nonce-1' 'strict-dynamic'");
    expect(csp).toContain("style-src 'self'");
    // The A8 header probe rejects the whole header if any directive carries
    // unsafe-inline, so the document CSP must be clean in every directive.
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    for (const directive of ['default-src', 'script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'object-src', 'frame-src', 'frame-ancestors', 'base-uri', 'form-action']) {
      expect(csp).toContain(directive);
    }
    expect(csp).toContain("frame-src 'none'");
  });

  it('relaxes script-src only in the documented dev mode, nothing else ([AUD-SEC-2])', () => {
    const dev = documentCsp('nonce-1', { dev: true });
    // CSP3 ignores 'unsafe-inline' when a nonce is in the same list, so the dev
    // form must drop the nonce for the relaxation to take effect at all.
    expect(dev).toContain("script-src 'self' 'unsafe-eval' 'unsafe-inline'");
    expect(dev).not.toContain('nonce-1');
    expect(dev).toContain("style-src 'self' 'unsafe-inline'");
    expect(dev).toContain("object-src 'none'");
    // Production keeps the strict form even when the flag is passed.
    expect(documentCsp('nonce-1', { dev: false })).not.toContain('unsafe-inline');
  });

  it('sets every hardened header', () => {
    const headers = securityHeaders();
    expect(headers['Strict-Transport-Security']).toContain('max-age=63072000');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers['Content-Security-Policy']).toBe(buildCsp());
  });

  it('marks admin surfaces no-store/private', () => {
    expect(isPrivatePath('/admin')).toBe(true);
    expect(isPrivatePath('/admin/projects')).toBe(true);
    expect(isPrivatePath('/api/v1/admin/projects')).toBe(true);
    expect(isPrivatePath('/projects')).toBe(false);
    expect(isPrivatePath('/administrator')).toBe(false);
    expect(headersForPath('/admin/x')['Cache-Control']).toBe('no-store, private');
    expect(headersForPath('/projects')['Cache-Control']).toBeUndefined();
    fc.assert(fc.property(fc.webPath(), (path) => {
      expect(typeof headersForPath(path)['Content-Security-Policy']).toBe('string');
    }), { numRuns });
  });
});

describe('SEC-7 / SEC-10: AES-256-GCM envelope encryption', () => {
  it('round-trips arbitrary unicode plaintext', () => {
    fc.assert(fc.property(fc.string({ maxLength: 500 }), (plaintext) => {
      const envelope = encrypt(plaintext, DEV_ENCRYPTION_KEY_HEX);
      expect(envelope.startsWith(ENVELOPE_PREFIX + ':')).toBe(true);
      expect(envelope.split(':')).toHaveLength(4);
      expect(decrypt(envelope, DEV_ENCRYPTION_KEY_HEX)).toBe(plaintext);
    }), { numRuns });
  });

  it('is non-deterministic but verifiable', () => {
    const a = encrypt('same', DEV_ENCRYPTION_KEY_HEX);
    const b = encrypt('same', DEV_ENCRYPTION_KEY_HEX);
    expect(a).not.toBe(b);
    expect(isEnvelope(a)).toBe(true);
    expect(isEnvelope('nope')).toBe(false);
    expect(isEnvelope('v2:aa:bb:cc')).toBe(false);
    // Rotation probes arbitrary row values, so non-strings must be rejected
    // rather than crash the probe (found by the A11 RUNBOOK walkthrough).
    expect(isEnvelope(undefined as unknown as string)).toBe(false);
    expect(isEnvelope(null as unknown as string)).toBe(false);
    expect(isEnvelope(42 as unknown as string)).toBe(false);
  });

  it('rejects tampering, wrong keys and malformed envelopes', () => {
    const envelope = encrypt('secret', DEV_ENCRYPTION_KEY_HEX);
    const parts = envelope.split(':');
    const tampered = [parts[0], parts[1], parts[2], Buffer.from('evil').toString('base64url')].join(':');
    expect(() => decrypt(tampered, DEV_ENCRYPTION_KEY_HEX)).toThrow();
    expect(() => decrypt(envelope, 'b'.repeat(64))).toThrow();
    expect(() => decrypt('v1:only:three', DEV_ENCRYPTION_KEY_HEX)).toThrow(/Malformed/);
    expect(() => encrypt('x', 'short')).toThrow(/MASTER_ENCRYPTION_KEY/);
    expect(() => encrypt('x', DEV_ENCRYPTION_KEY_HEX, Buffer.alloc(4))).toThrow(/IV/);
  });

  it('rotates envelopes between keys', () => {
    const next = 'c'.repeat(64);
    const rotated = rotateEnvelope(encrypt('rotate-me', DEV_ENCRYPTION_KEY_HEX), DEV_ENCRYPTION_KEY_HEX, next);
    expect(decrypt(rotated, next)).toBe('rotate-me');
    expect(() => decrypt(rotated, DEV_ENCRYPTION_KEY_HEX)).toThrow();
  });

  it('constant-time comparison and hashing helpers', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('a', 'longer-value')).toBe(false);
    expect(sha256('abc')).toHaveLength(64);
    expect(hmacSha256('a', 'k')).toBe(hmacSha256('a', 'k'));
    expect(hmacSha256('a', 'k')).not.toBe(hmacSha256('a', 'k2'));
    expect(blindIndex(' A@B.com ', 'key')).toBe(blindIndex('a@b.com', 'key'));
    expect(dailySalt(new Date('2024-05-01T12:00:00Z'), 'k')).toHaveLength(32);
    expect(dailySalt(new Date('2024-05-01T12:00:00Z'), 'k')).not.toBe(dailySalt(new Date('2024-05-02T12:00:00Z'), 'k'));
    fc.assert(fc.property(fc.integer({ min: 16, max: 64 }), (size) => {
      const token = randomToken(size);
      expect(token.length).toBeGreaterThanOrEqual(size);
      expect(randomToken(size)).not.toBe(token);
    }), { numRuns });
  });
});

import { assertSafeExternalUrl, checkUrlSafety, expandIpv6, isPrivateIpv4, isPrivateIpv6, isSafeUrl, parseIpv4, SsrfBlockedError } from '@/lib/security/ssrf';

describe('SEC-8: SSRF guard', () => {
  const blocked = [
    'http://localhost/', 'http://localhost:3000/x', 'http://127.0.0.1/', 'http://127.1.2.3/', 'http://0.0.0.0/',
    'http://10.0.0.1/', 'http://172.16.0.1/', 'http://172.31.255.255/', 'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/', 'http://100.64.0.1/', 'http://198.18.0.1/', 'http://224.0.0.1/',
    'file:///etc/passwd', 'ftp://example.com/x', 'gopher://example.com/', 'data:text/html,<script>',
    'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[fd00::1]/', 'http://[fe80::1]/', 'http://[ff02::1]/',
    'http://[::ffff:10.0.0.1]/', 'http://[64:ff9b::7f00:1]/', 'http://[::2]/', 'http://[::]/', 'http://metadata.google.internal/',
    'http://user:pass@example.com/', 'http://x.localhost/', 'http://service.internal/', 'not-a-url',
  ];
  it.each(blocked)('blocks %s', (url) => {
    expect(checkUrlSafety(url).safe).toBe(false);
    expect(() => assertSafeExternalUrl(url)).toThrow(SsrfBlockedError);
  });

  it('allows public http(s) hosts', () => {
    for (const url of ['https://example.com/x', 'http://93.184.216.34/', 'https://api.github.com/repos', 'http://[2606:2800:220:1:248:1893:25c8:1946]/']) {
      expect(checkUrlSafety(url).safe).toBe(true);
      expect(assertSafeExternalUrl(url)).toBeInstanceOf(URL);
    }
  });

  it('exposes the pure IP helpers for direct review', () => {
    expect(parseIpv4('1.2.3.4')).toEqual([1, 2, 3, 4]);
    expect(parseIpv4('1.2.3')).toBeNull();
    expect(parseIpv4('1.2.3.256')).toBeNull();
    expect(parseIpv4('1.2.3.a')).toBeNull();
    expect(isPrivateIpv4([192, 0, 0, 8])).toBe('ietf-protocol');
    expect(isPrivateIpv4([8, 8, 8, 8])).toBeNull();
    expect(expandIpv6('[::1]')).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(expandIpv6('::ffff:8.8.8.8')).toBeNull();
    expect(expandIpv6('1:2:3')).toBeNull();
    expect(expandIpv6('zzzz::1')).toBeNull();
    expect(expandIpv6('1:2:3:4:5:6:7:8:9')).toBeNull();
    expect(isPrivateIpv6([0, 0, 0, 0, 0, 0xffff, 0x0808, 0x0808])).toBe('ipv4-mapped');
    expect(isPrivateIpv6([0x64, 0x1234, 0, 0, 0, 0, 0, 1])).toBeNull();
    expect(isPrivateIpv6([0x2606, 0x2800, 0x220, 1, 0x248, 0x1893, 0x25c8, 0x1946])).toBeNull();
  });

  it('blocks the remaining hostile host forms', () => {
    for (const url of ['http://192.0.0.8/', 'http://[::ffff:8.8.8.8]/', 'http://[fe80::1%25eth0]/', 'http://example.com./']) {
      const verdict = checkUrlSafety(url);
      expect(typeof verdict.reason).toBe('string');
      if (url.includes('example.com')) expect(verdict.safe).toBe(true);
      else expect(verdict.safe).toBe(false);
    }
  });

  it('isSafeUrl accepts anchors and relative paths', () => {
    expect(isSafeUrl('#section')).toBe(true);
    expect(isSafeUrl('/projects/x')).toBe(true);
    expect(isSafeUrl('//evil.com/x')).toBe(false);
    expect(isSafeUrl('https://example.com')).toBe(true);
  });

  it('property: anything private is rejected and anything accepted is http(s)', () => {
    const octet = fc.integer({ min: 0, max: 255 });
    fc.assert(fc.property(octet, octet, octet, octet, (a, b, c, d) => {
      const url = 'http://' + [a, b, c, d].join('.') + '/x';
      const verdict = checkUrlSafety(url);
      const privateV4 = a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
      expect(verdict.safe).toBe(!privateV4);
    }), { numRuns });
    fc.assert(fc.property(fc.webUrl(), (url) => {
      const verdict = checkUrlSafety(url);
      if (verdict.safe) {
        const parsed = new URL(url);
        expect(['http:', 'https:']).toContain(parsed.protocol);
      }
      expect(typeof verdict.reason).toBe('string');
    }), { numRuns });
  });
});
