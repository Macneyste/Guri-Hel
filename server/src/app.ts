import express, { type Express } from 'express';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { createPolicies, listRoutes, type Mount } from './middleware/policy.js';
import { createLimiter } from './middleware/rate-limit.js';
import { requestLog } from './middleware/request-log.js';
import { securityHeaders } from './middleware/security-headers.js';
import { authRoutes, mobileAuthRoutes } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createCookies } from './modules/auth/cookies.js';
import { createKeys } from './modules/auth/keys.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { locationRoutes } from './modules/locations/location.routes.js';
import { propertyRoutes } from './modules/properties/property.routes.js';
import { adminRoutes } from './modules/users/admin.routes.js';

export interface AppDependencies {
  env: Env;
  logger: Logger;
  isReady: () => Promise<boolean>;
  /** Folder of the built client. Development leaves it out because Vite serves the client. */
  clientDir?: string;
}

/** Every API router. `listRoutes` checks that each route in them has an access policy. */
export function createMounts({ env, isReady }: Pick<AppDependencies, 'env' | 'isReady'>): Mount[] {
  const keys = createKeys(env);
  const cookies = createCookies(env.isProduction);
  const policies = createPolicies({ env, keys, cookies });
  const service = createAuthService(env, keys, createLimiter(env));
  const auth = { policies, service, cookies, keys };
  return [
    { path: '/api/v1/health', router: healthRoutes(policies, isReady) },
    { path: '/api/v1/auth/mobile', router: mobileAuthRoutes(auth) },
    { path: '/api/v1/auth', router: authRoutes(auth) },
    { path: '/api/v1/admin', router: adminRoutes(policies) },
    { path: '/api/v1/cities', router: locationRoutes(policies) },
    { path: '/api/v1/properties', router: propertyRoutes(policies) },
  ];
}

export function createApp({ env, logger, isReady, clientDir }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.set('trust proxy', env.trustProxyHops === 0 ? false : env.trustProxyHops);

  app.use(requestLog(logger));
  app.use(securityHeaders(env));
  app.use(express.json({ limit: '100kb' }));

  const mounts = createMounts({ env, isReady });
  listRoutes(mounts);
  for (const { path, router } of mounts) app.use(path, router);
  app.use('/api', notFound);

  if (clientDir) {
    app.use(
      '/assets',
      express.static(`${clientDir}/assets`, { immutable: true, maxAge: '1y', index: false }),
      notFound,
    );
    app.use(express.static(clientDir, { index: false }));
    app.get('/{*path}', (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: clientDir });
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
