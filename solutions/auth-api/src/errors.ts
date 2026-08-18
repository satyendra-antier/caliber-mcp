export class AuthError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string
  ) {
    super(message || code);
  }
}

export function badRequest(code: string): AuthError {
  return new AuthError(400, code);
}

export function unauthorized(code: string): AuthError {
  return new AuthError(401, code);
}

export function conflict(code: string): AuthError {
  return new AuthError(409, code);
}
