# HTTP Status Codes in Practice — Corrections

## Shared error schema

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable explanation",
    "details": {}
  },
  "requestId": "req_live_from_gateway"
}
```

`requestId` is whatever the API gateway stamped on the request (not a made-up constant). Clients echo it in support tickets.

**401 vs 403:** use **401** when credentials are missing/invalid (identity unknown). Use **403** when identity is known but the action is forbidden. Do not collapse both into 401.

**404 masking:** for private resources, some teams return 404 instead of 403 so existence is not leaked. Document that policy explicitly if you adopt it.

## Corrections

### 1) Form submission missing a required field
**Old:** `200` + `{ "success": false, "msg": "email required" }`  
**New status: 422 Unprocessable Entity** — JSON parsed, but a required field failed validation.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields failed validation",
    "details": { "fields": { "email": "required" } }
  },
  "requestId": "req_live_from_gateway"
}
```

### 2) Client requests a resource that does not exist
**Old:** `200` + `{ "success": false, "data": null }`  
**New status: 404 Not Found** — unknown id (or intentionally hidden under a 404-masking policy).

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "The requested resource was not found",
    "details": { "resource": "user", "id": "42" }
  },
  "requestId": "req_live_from_gateway"
}
```

### 3) Account deletion succeeds
**Old:** `200` + full user object still in the body  
**New status: 204 No Content** — delete succeeded; empty body so clients do not treat the account as still readable.

*(empty body)*

### 4) Request arrives with no auth token
**Old:** `200` + `{ "success": false, "error": "please login" }`  
**New status: 401 Unauthorized** — credentials missing/invalid (not 403).

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Authentication credentials are missing or invalid",
    "details": { "hint": "Send Authorization: Bearer <token>" }
  },
  "requestId": "req_live_from_gateway"
}
```

### 5) Payment processing crashes unexpectedly on the server
**Old:** `200` + `{ "success": false, "error": "something went wrong" }`  
**New status: 500 Internal Server Error** — unexpected server failure, not a client input problem.

```json
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An unexpected error occurred while processing the payment",
    "details": {}
  },
  "requestId": "req_live_from_gateway"
}
```

### Adjacent case often missed: duplicate create → 409 Conflict
If `POST /users` retries with an email that already exists: **409 Conflict** with the same schema (`code: "CONFLICT"`), not 422 and not 200. 422 is for field-shape/validation; 409 is for state conflicts.

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A user with this email already exists",
    "details": { "fields": { "email": "already_registered" } }
  },
  "requestId": "req_live_from_gateway"
}
```

Rate-limit exhaustion is commonly **429**; document Retry-After when you enforce it.

## Why 200-for-errors breaks clients

HTTP clients, SDKs, and gateways treat **2xx as success** and drive retries/alerts from **4xx/5xx**. If failures are `200 + { success: false }`, libraries do not throw, monitors miss error-rate spikes, and caches may store failure payloads as successful responses. Clients then invent bespoke body parsing instead of using standard status handling.
