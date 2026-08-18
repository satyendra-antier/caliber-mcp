import express, { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { COOKIE_NAME, COOKIE_PATH, REFRESH_TTL_MS } from './constants';
import { AuthError } from './errors';
import { createAuthService, validateCredentials } from './auth';

export type AuthService = ReturnType<typeof createAuthService>;

function setRefreshCookie(res: Response, raw: string): void {
  res.cookie(COOKIE_NAME, raw, {
    httpOnly: true,
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: REFRESH_TTL_MS,
    secure: process.env.COOKIE_SECURE === '1',
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, path: COOKIE_PATH, sameSite: 'lax' });
}

function bearer(req: Request): string {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return '';
  return h.slice('Bearer '.length).trim();
}

export function createApp(service: AuthService) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  app.post('/auth/register', async (req, res, next) => {
    try {
      const creds = validateCredentials(req.body?.email, req.body?.password);
      const out = await service.register(creds.email, creds.password);
      setRefreshCookie(res, out.refreshToken);
      res.status(201).json({ accessToken: out.accessToken, user: out.user });
    } catch (e) {
      next(e);
    }
  });

  app.post('/auth/login', async (req, res, next) => {
    try {
      const creds = validateCredentials(req.body?.email, req.body?.password);
      const out = await service.login(creds.email, creds.password);
      setRefreshCookie(res, out.refreshToken);
      res.json({ accessToken: out.accessToken, user: out.user });
    } catch (e) {
      next(e);
    }
  });

  app.post('/auth/refresh', (req, res, next) => {
    try {
      const raw = req.cookies?.[COOKIE_NAME] as string | undefined;
      const out = service.rotateRefresh(raw || '');
      setRefreshCookie(res, out.refreshToken);
      res.json({ accessToken: out.accessToken, user: out.user, graceRetry: out.graceRetry });
    } catch (e) {
      clearRefreshCookie(res);
      next(e);
    }
  });

  app.delete('/auth/logout', (req, res, next) => {
    try {
      const raw = req.cookies?.[COOKIE_NAME] as string | undefined;
      service.logout(raw);
      clearRefreshCookie(res);
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  function requireAccess(req: Request, res: Response, next: NextFunction): void {
    try {
      res.locals.user = service.readAccess(bearer(req));
      next();
    } catch (e) {
      next(e);
    }
  }

  app.get('/me', requireAccess, (_req, res) => {
    res.json({ user: res.locals.user });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AuthError) {
      res.status(err.status).json({ error: err.code });
      return;
    }
    res.status(500).json({ error: 'internal' });
  });

  return app;
}
