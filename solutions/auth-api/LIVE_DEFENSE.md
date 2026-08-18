# Follow-ups

## Access vs refresh
Access JWT 15m in JSON, stateless, Authorization Bearer. Refresh opaque httpOnly cookie, 7d, rotated. GET /me never reads the cookie.

## Grace vs reuse
Retry old refresh within 15s → same successor. After 15s → revoke family, 401 refresh_reuse. Attack still allowed: replay inside grace. UX cost: late retry logs that family out.

## Logout vs access JWT
DELETE /auth/logout revokes refresh family only. Already-issued access token works until 15m exp. That is the stateless JWT tradeoff; a denylist would put auth back on the critical path for every /me.
