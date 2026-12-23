import { randomBytes } from 'node:crypto';
import { can, isStaff, type Permission } from '@gurihel/shared';
import type { Request, RequestHandler, Response, Router } from 'express';
import type { Env } from '../config/env.js';
import type { Cookies } from '../modules/auth/cookies.js';
import { hmac, sameText, type Keys } from '../modules/auth/keys.js';
import { authenticate, type Auth } from '../modules/auth/session.service.js';
import { AppError } from './errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'x-csrf-token';

/** Every policy handler and its description. `listRoutes` refuses a route that has none. */
const registry = new WeakMap<RequestHandler, string>();
function register(description: string, handler: RequestHandler): RequestHandler {
  registry.set(handler, description);
  return handler;
}

const csrfFailed = () => new AppError('CSRF_FAILED', 'The request was not accepted.');

/** The signed-in person. Only routes with an `authenticated` or `permission` policy have one. */
export function currentAuth(res: Response): Auth {
  const auth = res.locals.auth as Auth | undefined;
  if (!auth) throw new AppError('UNAUTHENTICATED', 'Please sign in.');
  return auth;
}

export function createPolicies({
  env,
  keys,
  cookies,
}: {
  env: Pick<Env, 'publicAppUrl' | 'clientUrl' | 'corsOrigins' | 'mobileAuthEnabled'>;
  keys: Keys;
  cookies: Cookies;
}) {
  const origins = new Set([
    new URL(env.publicAppUrl).origin,
    new URL(env.clientUrl).origin,
    ...env.corsOrigins,
  ]);

  const sign = (keyIndex: number, binding: string, nonce: string) => {
    const key = keys.csrf[keyIndex];
    return key && `${nonce}.${key.id}.${hmac(key, `${binding}.${nonce}`)}`;
  };
  function createCsrfToken(binding: string): string {
    return sign(0, binding, randomBytes(16).toString('base64url')) ?? '';
  }

  /** The browser sends cookies by itself, so a change also needs proof that our page asked. */
  function assertSameSite(req: Request): string {
    const site = req.get('sec-fetch-site');
    const origin = req.get('origin');
    if (!origin || !origins.has(origin)) throw csrfFailed();
    if (site && site !== 'same-origin' && site !== 'same-site') throw csrfFailed();
    const binding = cookies.read(req, 'binding');
    const token = req.get(CSRF_HEADER);
    if (!binding || !token) throw csrfFailed();
    const [nonce = '', keyId] = token.split('.');
    const expected = sign(
      keys.csrf.findIndex((key) => key.id === keyId),
      binding,
      nonce,
    );
    if (!expected || !sameText(expected, token)) throw csrfFailed();
    return binding;
  }

  async function signIn(req: Request, res: Response): Promise<Auth> {
    res.set('Cache-Control', 'no-store');
    const header = req.get('authorization');
    if (header !== undefined) {
      const token = /^Bearer ([\w.-]{1,2000})$/.exec(header)?.[1];
      if (!token || !env.mobileAuthEnabled) {
        throw new AppError('UNAUTHENTICATED', 'Please sign in.');
      }
      return authenticate(keys, token, 'mobile');
    }
    const token = cookies.read(req, 'access');
    if (!token) throw new AppError('UNAUTHENTICATED', 'Please sign in.');
    const binding = SAFE_METHODS.has(req.method) ? undefined : assertSameSite(req);
    const auth = await authenticate(keys, token, 'web');
    if (binding !== undefined && binding !== auth.session._id.toHexString()) throw csrfFailed();
    return auth;
  }

  return {
    createCsrfToken,
    /** Anyone. A change still needs the CSRF token. */
    everyone: register('public', (req, _res, next) => {
      if (!SAFE_METHODS.has(req.method)) assertSameSite(req);
      next();
    }),
    /** The phone app before sign-in. A browser always reveals itself with one of these headers. */
    phoneApp: register('public, phone app only', (req, res, next) => {
      if (!env.mobileAuthEnabled) throw new AppError('NOT_FOUND', 'This resource does not exist.');
      if (['origin', 'sec-fetch-site', 'cookie'].some((name) => req.get(name) !== undefined)) {
        throw new AppError('FORBIDDEN', 'This address is only for the phone app.');
      }
      res.set('Cache-Control', 'no-store');
      next();
    }),
    authenticated: register('authenticated', async (req, res, next) => {
      res.locals.auth = await signIn(req, res);
      next();
    }),
    permission: (permission: Permission) =>
      register(`permission ${permission}`, async (req, res, next) => {
        const auth = await signIn(req, res);
        if (!can(auth.user.role, permission)) {
          throw new AppError('FORBIDDEN', 'You may not do this.');
        }
        if (isStaff(auth.user.role) && !auth.user.mfaEnabled) {
          throw new AppError('MFA_SETUP_REQUIRED', 'Set up the second step first.');
        }
        res.locals.auth = auth;
        next();
      }),
  };
}
export type Policies = ReturnType<typeof createPolicies>;

export interface Mount {
  path: string;
  router: Router;
}
export interface RouteInfo {
  method: string;
  path: string;
  policy: string;
}

/** Lists every API route with its policy. It throws, and the server does not start, if one has none. */
export function listRoutes(mounts: Mount[]): RouteInfo[] {
  return mounts.flatMap(({ path, router }) =>
    router.stack.flatMap((layer) => {
      if (!layer.route) {
        // A nested router would hide its routes from this check.
        if ('stack' in layer.handle) throw new Error(`${path}: mount every router at the top.`);
        return [];
      }
      const { route } = layer;
      const methods = new Set(route.stack.map((entry) => entry.method));
      return [...methods].map((method) => {
        const first = route.stack.find((entry) => entry.method === method);
        const policy = first && registry.get(first.handle);
        const name = `${method.toUpperCase()} ${path}${route.path}`;
        if (!policy) throw new Error(`${name} has no access policy as its first handler.`);
        return { method, path: `${path}${route.path === '/' ? '' : route.path}`, policy };
      });
    }),
  );
}
