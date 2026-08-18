# REST API Design Fundamentals — Blog Platform API

## Context & REST constraints applied

Designing a REST API for a blogging platform with **Users**, **Posts**, and **Comments**.

REST constraints honored in this design:

| Constraint | How we apply it |
|------------|-----------------|
| Client–server | JSON over HTTPS; UI/clients stay independent of storage |
| Stateless | Each request carries auth (`Authorization`); no server session for resource identity |
| Cacheable | `GET /posts` and `GET /posts/{id}` are cacheable; mutations are not |
| Uniform interface | Resource URLs + standard HTTP methods + explicit status codes + JSON representations |
| Layered system | Clients talk to the API gateway; DB topology is hidden |

## URL naming conventions

1. **Plural nouns** for collections: `/users`, `/posts`, `/comments` (never `/getUser`).
2. **Nest when ownership is intrinsic**: `/posts/{postId}/comments` for create/list under a post.
3. **Flat id when globally addressable**: `/comments/{commentId}` for PATCH/DELETE after creation.
4. **No verbs in paths** — the HTTP method is the verb.
5. Lowercase path segments; opaque string/UUID ids.
6. Query string for **filter / sort / pagination**, not for actions.

## Endpoint catalog (12 endpoints ≥ 10 minimum, users + posts + comments CRUD)

| # | Method | Path | Description | Why this method |
|---|--------|------|-------------|-----------------|
| 1 | POST | `/users` | Register a user | Creates a new resource |
| 2 | GET | `/users/{userId}` | Fetch profile | Safe, cacheable read |
| 3 | PATCH | `/users/{userId}` | Partial profile update | Sparse field updates without full replace |
| 4 | GET | `/posts` | List posts (paginated feed) | Collection read |
| 5 | POST | `/posts` | Create post (auth) | Creates member of collection |
| 6 | GET | `/posts/{postId}` | Fetch one post | Safe read |
| 7 | PUT | `/posts/{postId}` | Replace title+body | Idempotent full replace of the editable document |
| 8 | DELETE | `/posts/{postId}` | Delete post | Idempotent remove |
| 9 | GET | `/posts/{postId}/comments` | List comments for a post | Nested collection read |
| 10 | POST | `/posts/{postId}/comments` | Add a comment | Create under parent |
| 11 | PATCH | `/comments/{commentId}` | Edit own comment | Partial update by global id |
| 12 | DELETE | `/comments/{commentId}` | Delete comment | Remove by global id |

Example JSON shapes:

`POST /posts` request:
```json
{ "title": "REST naming that ages well", "body": "…" }
```
`201` response:
```json
{ "id": "post_100", "title": "REST naming that ages well", "authorId": "user_9", "createdAt": "2026-08-11T12:05:00Z" }
```

## HTTP status code reference (success / not found / validation / unauthorised / server error)

| Scenario | Code | Example |
|----------|------|---------|
| Successful read/update with body | **200** | `GET /posts/123`, `PATCH /users/9` |
| Successful create | **201** | `POST /posts` + `Location: /posts/123` |
| Successful delete, empty body | **204** | `DELETE /posts/123` |
| Malformed JSON | **400** | Body not parseable |
| Missing/invalid authentication | **401** | No/invalid `Authorization` |
| Authenticated but not allowed | **403** | Edit someone else's post |
| Unknown id | **404** | `GET /posts/missing` |
| Duplicate username/email | **409** | `POST /users` conflict |
| Field validation failure | **422** | Empty title / invalid email |
| Unhandled server bug | **500** | Unexpected exception |
| Dependency outage | **503** | Database unavailable |

## Pagination strategy for `GET /posts` (cursor, with sample)

**Choice: cursor-based pagination** keyed on `(createdAt, id)`.

Why not offset: deep `OFFSET` is expensive and pages drift when new posts insert at the top of a busy feed.

### Sample request

```http
GET /posts?limit=20&cursor=eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTExVDEyOjAwOjAwWiIsImlkIjoicG9zdF85OSJ9
Authorization: Bearer <token>
```

### Sample response

```json
{
  "data": [
    {
      "id": "post_100",
      "title": "REST naming that ages well",
      "authorId": "user_9",
      "createdAt": "2026-08-11T12:05:00Z"
    }
  ],
  "pageInfo": {
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTExVDEyOjA1OjAwWiIsImlkIjoicG9zdF8xMDAifQ",
    "hasNextPage": true,
    "limit": 20
  }
}
```

Clients stop when `hasNextPage` is false. Server caps `limit` (max 100).

## Design decision + rejected alternative (200+ word trade-off)

**Decision:** Nest **create/list** under `/posts/{postId}/comments`, but address **individual** comments at `/comments/{commentId}` for PATCH/DELETE. Separately: use **PUT** for full post replace and **PATCH** for sparse user/comment edits. Use **cursor** pagination on the public feed.

**Rejected alternative A:** Pure nesting only — `PATCH /posts/{postId}/comments/{commentId}` for every mutation.  
**Rejected alternative B:** Offset pagination (`?page=3&pageSize=20`) for `GET /posts`.  
**Rejected alternative C:** Always return HTTP 200 with `{ success: false }` in the body.

**Trade-off analysis:** Pure nesting makes ownership obvious in the URL and makes the first authz check (“does this comment belong to this post?”) trivial. The cost shows up in product flows that already hold a `commentId` from email/push deep links: the client must also know `postId`, which forces an extra lookup or fatter notification payloads. Flat comment ids keep those flows simple while still enforcing author checks server-side. The downside of flat ids is weaker visual hierarchy; we mitigate by always returning `postId` inside the comment representation and validating membership before mutation. This hybrid mirrors common public APIs (e.g., GitHub-style comment addressing).

Cursor pagination costs more implementation complexity (opaque cursors, stable sort key) than offset pages, but avoids page drift and deep-offset scans on a write-heavy feed. We still allow offset in rare internal admin tables where total count matters and churn is low — different consumers, different trade-offs.

Returning real 4xx/5xx instead of “200 + success:false” lets API gateways, caches, and standard HTTP clients apply retry/monitoring rules correctly. The cost is discipline: every endpoint must document its codes in OpenAPI, and clients must handle them. That cost is repaid the first time a 503 burn-rate alert fires correctly instead of being hidden inside 200 OK bodies.

Finally, PUT vs PATCH: PUT keeps post edits idempotent and explicit (“here is the full editable document”); PATCH avoids forcing profile UIs to resend unchanged fields. Choosing one verb for everything would be simpler to teach and worse to use.

## Consistent error body

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "title is required",
    "fields": { "title": "required" },
    "requestId": "req_01JABC..."
  }
}
```

## Docs layout for handoff (shipped in this submission)

```
rest-api/docs/endpoints.md
rest-api/docs/pagination.md
rest-api/docs/status-codes.md
rest-api/openapi/blog-api.yaml
```

This file (`rest-api-design.md`) is the single narrative overview. Detailed tables live in `rest-api/docs/*` — not duplicated elsewhere.
