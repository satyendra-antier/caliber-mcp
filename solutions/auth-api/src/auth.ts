import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ACCESS_TTL_SEC, BCRYPT_ROUNDS, EMAIL_RE, MIN_PASSWORD, REFRESH_GRACE_MS, REFRESH_TTL_MS } from './constants';
import { conflict, unauthorized, badRequest } from './errors';

export type User = { id: string; email: string; passwordHash: string };

export type RefreshRow = {
  userId: string;
  familyId: string;
  expiresAt: number;
  replacedByHash: string | null;
  rotatedAt: number | null;
  /** Raw successor kept only so a retry inside GRACE can replay the same cookie. */
  successorRaw: string | null;
  revoked: boolean;
};

export type Clock = () => number;

export function hashRefresh(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function createAuthService(opts: { jwtSecret: string; now?: Clock }) {
  const now = opts.now ?? (() => Date.now());
  const usersByEmail = new Map<string, User>();
  const usersById = new Map<string, User>();
  const refreshByHash = new Map<string, RefreshRow>();

  function publicUser(u: User) {
    return { id: u.id, email: u.email };
  }

  function signAccess(user: User): string {
    return jwt.sign({ sub: user.id, email: user.email, jti: randomBytes(8).toString('hex') }, opts.jwtSecret, {
      expiresIn: ACCESS_TTL_SEC,
    });
  }

  function mintRefresh(userId: string, familyId: string): string {
    const raw = randomBytes(32).toString('hex');
    refreshByHash.set(hashRefresh(raw), {
      userId,
      familyId,
      expiresAt: now() + REFRESH_TTL_MS,
      replacedByHash: null,
      rotatedAt: null,
      successorRaw: null,
      revoked: false,
    });
    return raw;
  }

  function revokeFamily(familyId: string): void {
    for (const row of refreshByHash.values()) {
      if (row.familyId === familyId) {
        row.revoked = true;
        row.successorRaw = null;
      }
    }
  }

  async function register(email: string, password: string) {
    const e = email.trim().toLowerCase();
    if (usersByEmail.has(e)) throw conflict('email_taken');
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user: User = { id: randomBytes(16).toString('hex'), email: e, passwordHash };
    usersByEmail.set(e, user);
    usersById.set(user.id, user);
    const familyId = randomBytes(16).toString('hex');
    return { user: publicUser(user), accessToken: signAccess(user), refreshToken: mintRefresh(user.id, familyId) };
  }

  async function login(email: string, password: string) {
    const user = usersByEmail.get(email.trim().toLowerCase());
    if (!user) throw unauthorized('invalid_credentials');
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw unauthorized('invalid_credentials');
    const familyId = randomBytes(16).toString('hex');
    return { user: publicUser(user), accessToken: signAccess(user), refreshToken: mintRefresh(user.id, familyId) };
  }

  function rotateRefresh(raw: string): { accessToken: string; refreshToken: string; user: { id: string; email: string }; graceRetry: boolean } {
    if (!raw) throw unauthorized('invalid_refresh');
    const hash = hashRefresh(raw);
    const row = refreshByHash.get(hash);
    if (!row || row.revoked || row.expiresAt <= now()) throw unauthorized('invalid_refresh');

    if (row.replacedByHash) {
      const age = now() - (row.rotatedAt ?? 0);
      if (age <= REFRESH_GRACE_MS && row.successorRaw) {
        const user = usersById.get(row.userId);
        if (!user) throw unauthorized('invalid_refresh');
        return {
          accessToken: signAccess(user),
          refreshToken: row.successorRaw,
          user: publicUser(user),
          graceRetry: true,
        };
      }
      revokeFamily(row.familyId);
      throw unauthorized('refresh_reuse');
    }

    const user = usersById.get(row.userId);
    if (!user) throw unauthorized('invalid_refresh');
    const nextRaw = mintRefresh(user.id, row.familyId);
    row.replacedByHash = hashRefresh(nextRaw);
    row.rotatedAt = now();
    row.successorRaw = nextRaw;
    return { accessToken: signAccess(user), refreshToken: nextRaw, user: publicUser(user), graceRetry: false };
  }

  function logout(raw: string | undefined): void {
    if (!raw) return;
    const row = refreshByHash.get(hashRefresh(raw));
    if (row) revokeFamily(row.familyId);
  }

  function readAccess(token: string): { id: string; email: string } {
    if (!token) throw unauthorized('missing_token');
    try {
      const payload = jwt.verify(token, opts.jwtSecret) as jwt.JwtPayload;
      const user = usersById.get(String(payload.sub));
      if (!user) throw unauthorized('invalid_token');
      return publicUser(user);
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) throw unauthorized('token_expired');
      if (err && typeof err === 'object' && 'code' in err) throw err;
      throw unauthorized('invalid_token');
    }
  }

  function getUserSecretState(email: string) {
    return usersByEmail.get(email.trim().toLowerCase());
  }

  function inspectRefresh(raw: string) {
    return refreshByHash.get(hashRefresh(raw));
  }

  return { register, login, rotateRefresh, logout, readAccess, getUserSecretState, inspectRefresh, revokeFamily };
}

export function validateCredentials(email: unknown, password: unknown): { email: string; password: string } {
  if (typeof email !== 'string' || typeof password !== 'string') throw badRequest('invalid_body');
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) throw badRequest('invalid_email');
  if (password.length < MIN_PASSWORD) throw badRequest('password_too_short');
  return { email: e, password };
}
