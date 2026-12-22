import express, { type Express } from 'express';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { requestLog } from './middleware/request-log.js';
import { securityHeaders } from './middleware/security-headers.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { locationRoutes } from './modules/locations/location.routes.js';
import { propertyRoutes } from './modules/properties/property.routes.js';

export interface AppDependencies {
  env: Env;
  logger: Logger;
  isReady: () => Promise<boolean>;
  /** Folder of the built client. Development leaves it out because Vite serves the client. */
  clientDir?: string;
}

export function createApp({ env, logger, isReady, clientDir }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.set('trust proxy', env.trustProxyHops === 0 ? false : env.trustProxyHops);

  app.use(requestLog(logger));
  app.use(securityHeaders(env));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1/health', healthRoutes(isReady));
  app.use('/api/v1/cities', locationRoutes());
  app.use('/api/v1/properties', propertyRoutes());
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
