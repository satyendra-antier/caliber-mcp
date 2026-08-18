# Status codes

| Code | When |
|------|------|
| 200 | read/update with body |
| 201 | create (+ Location) |
| 204 | delete, empty body |
| 400 | malformed JSON |
| 401 | missing/invalid auth |
| 403 | authenticated but forbidden |
| 404 | unknown id |
| 409 | conflict (duplicate email) |
| 422 | field validation |
| 500 | unexpected server bug |
| 503 | dependency outage |

Error envelope:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "title is required", "fields": { "title": "required" }, "requestId": "req_…" } }
```
