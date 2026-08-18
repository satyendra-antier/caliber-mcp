// Verifies Authorization: Bearer <token> and sets req.user.
// Lab token: base64url(json).base64url(hmac-sha256)
const crypto = require("crypto");
const { sendError } = require("../utils/httpError");

const MAX_TOKEN_CHARS = 4096;

function resolveAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production");
  }
  console.warn("[requireAuth] AUTH_SECRET unset; using lab-only default. Do not use in production.");
  return "lab-only-auth-secret-change-me";
}

const AUTH_SECRET = resolveAuthSecret();

function b64urlEncode(buf) {
  return Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function b64urlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  return Buffer.from((str + pad).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function sign(payloadB64) {
  return b64urlEncode(crypto.createHmac("sha256", AUTH_SECRET).update(payloadB64).digest());
}

function mintAccessToken({ id, canSearchUsers = false, ttlSec = 3600 } = {}) {
  if (!id) throw new Error("mintAccessToken requires id");
  const payload = {
    id: String(id),
    canSearchUsers: Boolean(canSearchUsers),
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const payloadB64 = b64urlEncode(JSON.stringify(payload));
  return `${payloadB64}.${sign(payloadB64)}`;
}

function verifyAccessToken(token) {
  if (typeof token !== "string" || token.length > MAX_TOKEN_CHARS) {
    throw new Error("token too large or not a string");
  }
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("malformed token");
  const [payloadB64, sig] = parts;
  const expected = sign(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("bad signature");
  }
  const payload = JSON.parse(b64urlDecode(payloadB64).toString("utf8"));
  if (!payload || typeof payload.id !== "string") throw new Error("bad payload");
  if (typeof payload.exp === "number" && payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error("expired");
  }
  return { id: payload.id, canSearchUsers: Boolean(payload.canSearchUsers) };
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    return sendError(res, 401, "UNAUTHENTICATED", "Authentication required", {
      hint: "Send Authorization: Bearer <token>",
    });
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return sendError(res, 401, "UNAUTHENTICATED", "Authentication required", {
      hint: "Bearer token was empty",
    });
  }
  try {
    req.user = verifyAccessToken(token);
    return next();
  } catch {
    return sendError(res, 401, "UNAUTHENTICATED", "Authentication credentials are invalid", {});
  }
}

module.exports = { requireAuth, mintAccessToken, verifyAccessToken, MAX_TOKEN_CHARS };
