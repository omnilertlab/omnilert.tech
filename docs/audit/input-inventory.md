# Input Inventory & Validation Matrix ([AUD-DLV-2], [AUD-COD-5])

Every public and admin entry point validates all user/client input with Zod schemas.

| Route / Surface | Method | Parameters / Body | Validation Schema | Size Limits |
|---|---|---|---|---|
| `/api/waitlist` | POST | email, source, metadata | `waitlistSignupSchema` | email <= 320 chars |
| `/api/waitlist/data` | POST | email, token, action | `waitlistActionSchema` | action enum export/erase |
| `/api/v1/admin/projects` | POST | project payload | `projectCreateSchema` | slug <= 100, name <= 200 |
| `/api/v1/admin/projects/[id]` | PATCH | project fields | `projectUpdateSchema` | partial fields validated |
| `/admin/projects/[id]/releases` | POST | version, title, bullets | `releaseCreateSchema` | semver format enforced |
| `/admin/projects/[id]/docs` | POST | slug, title, markdown | `docCreateSchema` | markdown <= 40,000 chars |
| `/api/mcp` | POST | jsonrpc 2.0 payload | `mcpRequestSchema` | method and params validated |
| `/tools/stack-explorer` | GET | language, division, status, q | query string parser | arrays clamped |
