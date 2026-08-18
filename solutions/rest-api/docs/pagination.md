# Pagination — GET /posts

Cursor on `(createdAt, id)`. Cap `limit` at 100.

```http
GET /posts?limit=20&cursor=<opaque>
```

```json
{
  "data": [{ "id": "post_100", "title": "…", "authorId": "user_9", "createdAt": "2026-08-11T12:05:00Z" }],
  "pageInfo": { "nextCursor": "<opaque>", "hasNextPage": true, "limit": 20 }
}
```

Reject offset for the public feed (page drift + deep OFFSET cost). Offset only for low-churn admin tables.
