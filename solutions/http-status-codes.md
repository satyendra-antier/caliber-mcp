# HTTP Status Codes in Practice

## Purpose

HTTP status codes are a **shared contract** between API producers and consumers. Clients branch on class and specific code; misuse forces every client to parse bodies for control flow.

## Classes at a glance

| Range | Meaning | Client expectation |
|------|---------|--------------------|
| 1xx | Informational | Rare in app APIs |
| 2xx | Success | Body/shape as documented |
| 3xx | Redirection | Follow or fail per policy |
| 4xx | Client error | Fix request; usually safe to show user message |
| 5xx | Server error | Retry with backoff if idempotent; alert ops |

## Codes you should actually use in APIs

### Success
- **200 OK** — successful GET/PUT/PATCH/DELETE with body
- **201 Created** — successful POST that created a resource; include `Location`
- **202 Accepted** — async work queued; return a job id
- **204 No Content** — success with empty body (common for DELETE)

### Client errors
- **400 Bad Request** — malformed JSON / schema fail you cannot map finer
- **401 Unauthorized** — missing/invalid authentication
- **403 Forbidden** — authenticated but not allowed
- **404 Not Found** — resource id does not exist (or hide existence intentionally)
- **409 Conflict** — state conflict (duplicate email, version mismatch)
- **422 Unprocessable Entity** — well-formed but semantically invalid (validation)
- **429 Too Many Requests** — rate limit; send `Retry-After`

### Server errors
- **500 Internal Server Error** — unexpected bug (log + correlate id)
- **502/503/504** — gateway/upstream/timeout; clients may retry idempotent calls

## Practical mapping examples

| Situation | Code | Why |
|-----------|------|-----|
| GET /users/42 exists | 200 | Normal read |
| GET /users/42 missing | 404 | Unknown resource |
| POST /users duplicate email | 409 | Conflict with existing state |
| POST /users invalid email format | 422 | Semantic validation |
| POST /users no token | 401 | Auth missing |
| POST /users other tenant | 403 | Authz fail |
| DELETE /users/42 success | 204 | No body needed |
| POST /reports (async) | 202 | Processing later |
| DB down on GET | 503 | Temporary unavailability |

## Design decision + rejected alternative

**Decision:** Use **401 vs 403 distinctly**, and prefer **422** for field validation over dumping everything into 400.

**Rejected alternative:** Always return 200 with `{ success: false }` in the body.

**Trade-off:** Proper codes require client literacy and consistent server discipline, but enable HTTP caches, load balancers, monitoring (5xx burn rates), and standard retry libraries. Envelope-always-200 hides failures from infrastructure and creates bespoke client logic.

## Consistency rules for the team

1. Never use 200 for business failure
2. Never use 500 for bad user input
3. Document codes per endpoint in OpenAPI
4. Include a stable `error.code` + `requestId` in error bodies
5. Make PUT/DELETE idempotent so 404/204 semantics stay predictable

## Suggested layout

```
docs/api/
  status-codes.md
  errors.schema.json
openapi.yaml
```
