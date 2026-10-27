# Atelier Foundry - Application Threat Model ([AUD-DLV-2], [AUD-SEC-1])

## System Overview & Trust Boundaries
- **Untrusted Visitors**: Anonymous public Internet traffic accessing `/`, `/projects/*`, `/docs/*`, etc.
- **Authenticated Operators**: Studio founders/admins holding signed HttpOnly session cookies with PBKDF2 credentials and optional TOTP MFA.
- **Autonomous Agents**: Machine callers interacting with `/api/mcp`, `/api/v1/admin/*` using capability-scoped bearer tokens.
- **Webhook Emitters**: External platforms (GitHub, deploy services) signing payloads with HMAC-SHA256.

## Threat Vectors & Mitigations
1. **Formula Injection (CSV)**: Export endpoints sanitize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) with single-quote escaping.
2. **SSRF**: Outbound webhook URLs validate schemes, forbid loopback/private/link-local IPv4/IPv6 ranges before dispatch.
3. **Stored XSS via SVG**: All uploaded/served SVGs are parsed through AST allowlist (`sanitizeSvg`) stripping script, foreignObject, event handlers, and data URIs.
4. **IDOR & Privilege Escalation**: Capability-based authorization (`can(role, capability)`) enforced at service and route handler layers.
5. **Session Hijacking / CSRF**: SameSite Lax HttpOnly cookies, origin/host validation, and custom header checks (`X-Requested-With`).
