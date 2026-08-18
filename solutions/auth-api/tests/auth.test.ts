import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app';
import { createAuthService } from '../src/auth';
import { COOKIE_NAME, REFRESH_GRACE_MS } from '../src/constants';

const SECRET = 'test-jwt-secret';

function listen(app: ReturnType<typeof createApp>) {
  const server = http.createServer(app);
  return new Promise<{ server: http.Server; base: string }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

async function req(
  base: string,
  method: string,
  path: string,
  opts: { body?: unknown; token?: string; cookie?: string } = {}
) {
  const headers: Record<string, string> = {};
  if (opts.body) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const raw = setCookie.find((c) => c.startsWith(`${COOKIE_NAME}=`)) || '';
  const cookiePair = raw ? raw.split(';')[0] : '';
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, json, setCookie, cookiePair, rawSetCookie: raw };
}

describe('HTTP auth endpoints', () => {
  it('POST /auth/register hashes password, returns access token, sets httpOnly refresh cookie', async () => {
    const service = createAuthService({ jwtSecret: SECRET });
    const { server, base } = await listen(createApp(service));
    try {
      const res = await req(base, 'POST', '/auth/register', {
        body: { email: 'a@example.com', password: 'password1' },
      });
      assert.equal(res.status, 201);
      assert.ok(res.json.accessToken);
      assert.equal(res.json.user.email, 'a@example.com');
      assert.equal(res.json.user.passwordHash, undefined);
      assert.match(res.rawSetCookie, /HttpOnly/i);
      assert.doesNotMatch(res.rawSetCookie, /accessToken/);
      const stored = service.getUserSecretState('a@example.com');
      assert.ok(stored?.passwordHash);
      assert.notEqual(stored?.passwordHash, 'password1');
      assert.match(stored!.passwordHash, /^\$2[aby]\$/);
    } finally {
      server.close();
    }
  });

  it('POST /auth/login 401 on bad password; 200 + cookie on good', async () => {
    const service = createAuthService({ jwtSecret: SECRET });
    const { server, base } = await listen(createApp(service));
    try {
      await req(base, 'POST', '/auth/register', {
        body: { email: 'b@example.com', password: 'password1' },
      });
      const bad = await req(base, 'POST', '/auth/login', {
        body: { email: 'b@example.com', password: 'wrongpass' },
      });
      assert.equal(bad.status, 401);
      assert.equal(bad.json.error, 'invalid_credentials');
      const good = await req(base, 'POST', '/auth/login', {
        body: { email: 'b@example.com', password: 'password1' },
      });
      assert.equal(good.status, 200);
      assert.ok(good.json.accessToken);
      assert.match(good.rawSetCookie, /HttpOnly/i);
    } finally {
      server.close();
    }
  });

  it('POST /auth/refresh rotates cookie and GET /me works; missing/expired access is 401', async () => {
    const service = createAuthService({ jwtSecret: SECRET });
    const { server, base } = await listen(createApp(service));
    try {
      const reg = await req(base, 'POST', '/auth/register', {
        body: { email: 'c@example.com', password: 'password1' },
      });
      const me = await req(base, 'GET', '/me', { token: reg.json.accessToken });
      assert.equal(me.status, 200);
      assert.equal(me.json.user.email, 'c@example.com');

      const missing = await req(base, 'GET', '/me');
      assert.equal(missing.status, 401);

      const expired = jwt.sign(
        { sub: me.json.user.id, email: 'c@example.com', exp: Math.floor(Date.now() / 1000) - 60 },
        SECRET
      );
      const dead = await req(base, 'GET', '/me', { token: expired });
      assert.equal(dead.status, 401);
      assert.equal(dead.json.error, 'token_expired');

      const refreshed = await req(base, 'POST', '/auth/refresh', { cookie: reg.cookiePair });
      assert.equal(refreshed.status, 200);
      assert.ok(refreshed.json.accessToken);
      assert.notEqual(refreshed.json.accessToken, reg.json.accessToken);
      assert.ok(refreshed.cookiePair);
      assert.notEqual(refreshed.cookiePair, reg.cookiePair);

      const after = await req(base, 'GET', '/me', { token: refreshed.json.accessToken });
      assert.equal(after.status, 200);
    } finally {
      server.close();
    }
  });

  it('DELETE /auth/logout clears cookie; refresh after logout is 401', async () => {
    const service = createAuthService({ jwtSecret: SECRET });
    const { server, base } = await listen(createApp(service));
    try {
      const reg = await req(base, 'POST', '/auth/register', {
        body: { email: 'd@example.com', password: 'password1' },
      });
      const out = await req(base, 'DELETE', '/auth/logout', { cookie: reg.cookiePair });
      assert.equal(out.status, 204);
      assert.match(out.rawSetCookie, /refresh_token=/);
      const again = await req(base, 'POST', '/auth/refresh', { cookie: reg.cookiePair });
      assert.equal(again.status, 401);
    } finally {
      server.close();
    }
  });
});

describe('refresh rotation vs flaky wifi', () => {
  it('retry inside grace returns the same successor and does not revoke', () => {
    let t = 1_700_000_000_000;
    const service = createAuthService({ jwtSecret: SECRET, now: () => t });
    return service.register('e@example.com', 'password1').then(async (first) => {
      const a = service.rotateRefresh(first.refreshToken);
      const b = service.rotateRefresh(first.refreshToken);
      assert.equal(b.graceRetry, true);
      assert.equal(b.refreshToken, a.refreshToken);
      const third = service.rotateRefresh(a.refreshToken);
      assert.equal(third.graceRetry, false);
      assert.notEqual(third.refreshToken, a.refreshToken);
    });
  });

  it('reuse after grace revokes the family (replay)', async () => {
    let t = 1_700_000_000_000;
    const service = createAuthService({ jwtSecret: SECRET, now: () => t });
    const first = await service.register('f@example.com', 'password1');
    const rotated = service.rotateRefresh(first.refreshToken);
    t += REFRESH_GRACE_MS + 1;
    assert.throws(() => service.rotateRefresh(first.refreshToken), (err: { code?: string }) => err.code === 'refresh_reuse');
    assert.throws(() => service.rotateRefresh(rotated.refreshToken), (err: { code?: string }) => err.code === 'invalid_refresh');
  });
});
