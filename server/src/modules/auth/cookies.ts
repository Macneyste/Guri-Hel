import type { CookieOptions, Request, Response } from 'express';
import type { SignedIn } from './session.service.js';

const AUTH_PATH = '/api/v1/auth';

/**
 * Browsers accept a `__Host-` or `__Secure-` cookie only over HTTPS, so another site or a subdomain
 * cannot plant one. Development uses plain HTTP and plain names.
 */
export function createCookies(isProduction: boolean) {
  const host = isProduction ? '__Host-' : '';
  const secure = isProduction ? '__Secure-' : '';
  const names = {
    access: `${host}gh_access`,
    /** The session id, or a random value before sign-in. The CSRF token is bound to it. */
    binding: `${host}gh_sid`,
    refresh: `${secure}gh_refresh`,
    mfa: `${secure}gh_mfa`,
  };
  type Name = keyof typeof names;
  const options = (name: Name): CookieOptions => ({
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: name === 'refresh' || name === 'mfa' ? AUTH_PATH : '/',
  });

  const set = (res: Response, name: Name, value: string, expires?: Date) =>
    res.cookie(names[name], value, { ...options(name), ...(expires && { expires }) });
  const clear = (res: Response, name: Name) => res.clearCookie(names[name], options(name));

  return {
    set,
    clear,
    read(req: Request, name: Name): string | undefined {
      const prefix = `${names[name]}=`;
      return req.headers.cookie
        ?.split(/; ?/)
        .find((part) => part.startsWith(prefix))
        ?.slice(prefix.length);
    },
    signIn(res: Response, { accessToken, accessExpiresAt, refreshToken, session }: SignedIn) {
      set(res, 'access', accessToken, accessExpiresAt);
      set(res, 'refresh', refreshToken, session.expiresAt);
      set(res, 'binding', session._id.toHexString(), session.expiresAt);
      clear(res, 'mfa');
    },
    signOut(res: Response) {
      for (const name of ['access', 'refresh', 'binding', 'mfa'] as const) clear(res, name);
    },
  };
}
export type Cookies = ReturnType<typeof createCookies>;
