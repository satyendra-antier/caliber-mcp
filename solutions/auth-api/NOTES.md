# User authentication API (Express + TypeScript)

In-memory `Map` store. `npm test` is the evidence (`tsc` then `node --test`). No Redis/Postgres. Production `JWT_SECRET` is required (`src/index.ts`); tests use a local secret.

## Endpoints

| Method | Path | Behaviour |
|---|---|---|
| POST | `/auth/register` | email + password (min 8). bcrypt hash stored, never plaintext. **201** `{ accessToken, user }`. httpOnly `refresh_token` cookie. **409** `email_taken`. **400** `invalid_email` / `password_too_short`. |
| POST | `/auth/login` | bcrypt compare. **200** access token + new refresh family cookie. **401** `invalid_credentials` (same for unknown email — no user-enum). |
| POST | `/auth/refresh` | reads cookie, **rotates** refresh, returns new access token. |
| DELETE | `/auth/logout` | revokes that refresh **family**, clears cookie, **204**. |
| GET | `/me` | `Authorization: Bearer`. **200** `{ user }`. **401** `missing_token` / `invalid_token` / `token_expired`. |

Access JWT is in the **JSON body** (`jti` per issue so two refreshes in the same second are not byte-identical). Refresh is **only** the httpOnly cookie (`path=/auth`, `SameSite=Lax`). Cookie `Secure` is off unless `COOKIE_SECURE=1` (this lab’s tests are HTTP).

## TTL

- **Access: 15 minutes** (`ACCESS_TTL_SEC`). Short enough that a stolen bearer dies soon. Long enough that a mobile app on flaky wifi does not hit `/auth/refresh` on every screen. Stateless: **logout does not kill an already-issued access JWT**; that is accepted until expiry.
- **Refresh: 7 days** (`REFRESH_TTL_MS`). Session length for a work week. Stored as **SHA-256 of the raw token**, not the raw cookie.
- **Grace: 15 seconds** (`REFRESH_GRACE_MS`). See below. Not a substitute for a long access TTL.

## Stakeholder conflict (req 7) — rotation + reuse detection + grace

Security wants **single-use** refresh tokens (rotation + reuse detection). Mobile wants **not logging people out** when the refresh **response is lost** on airport wifi and the client retries with the **old** cookie.

**What we implemented** (not “set TTL to 30 days”):

1. Each login/register starts a **family**. Refresh is opaque (32 random bytes).
2. First `/auth/refresh` with a live token: mark it rotated (`replacedByHash`, `rotatedAt`), mint successor, set new cookie. Old token is spent.
3. **Same old token again within 15s**: treat as a **lost Set-Cookie / duplicate in-flight request**. Return the **same successor** (`graceRetry: true`). Do **not** revoke the family. The raw successor is kept on the parent row only for this window.
4. **Same old token after 15s**: **reuse detection**. `revokeFamily` — every row in that family, including the current successor. **401** `refresh_reuse`, cookie cleared.

Unknown-enum vs this: this is **not** try/catch around JWT. Valid cookie, already rotated, used too late → theft signal.

### Attack this still allows

An attacker who **replays the refresh cookie inside the 15s grace** of the legitimate rotation gets the **same successor** as the real client. For those 15 seconds we cannot tell thief vs retry. We do **not** claim we stop that race.

We also still allow **using a stolen access JWT until it expires** (15 min, no denylist).

### UX cost we accept

A refresh retry that arrives **after 15s** (captive portal holding the TCP request, user backgrounded the app) looks like replay and **signs that device family out**. That is the leftover of the original support complaint. We will not widen grace to minutes: that is a gift to a stolen cookie used the same afternoon.

If the **thief refreshes first** (outside anyone’s grace), they get the successor; the victim’s later use of the old cookie **after grace revokes the thief too**. Victim is logged out — that is the detection working, not a bug.

## Honesty

bcrypt cost is **4 in `NODE_ENV=test`**, **10 otherwise**. Hashes are `$2…` in tests. No HTTPS in `npm test`.
