# Security Assessment & Hostile Input Audit ([AUD-DLV-2], [AUD-SEC-2]..[AUD-SEC-14])

- **Secret Scanning**: Zero credentials or private keys committed in source or git history (`tools/security-scan.ts`).
- **Security Headers & CSP**: Strict Content Security Policy, X-Content-Type-Options: nosniff, Frame-Options: DENY, Referrer-Policy: strict-origin-when-cross-origin.
- **Cryptographic Algorithms**:
  - Passwords: PBKDF2-HMAC-SHA512 at 210,000 iterations.
  - Envelope Encryption: AES-256-GCM with authenticated tags.
  - Blind Indexing: HMAC-SHA256 for GDPR-compliant search.
  - Webhooks: HMAC-SHA256 signatures with constant-time equality comparisons.
