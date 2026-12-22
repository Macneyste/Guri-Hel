import type { RequestHandler } from 'express';
import helmet from 'helmet';
import type { Env } from '../config/env.js';

export function securityHeaders(env: Pick<Env, 'isProduction'>): RequestHandler[] {
  return [
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          // Mapbox draws in a worker made from a blob, and loads styles and tiles from its API.
          workerSrc: ["'self'", 'blob:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", 'https://api.mapbox.com', 'https://events.mapbox.com'],
        },
      },
      strictTransportSecurity: env.isProduction && {
        maxAge: 63_072_000,
        includeSubDomains: true,
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
    (_req, res, next) => {
      res.setHeader(
        'Permissions-Policy',
        'geolocation=(self), camera=(self), microphone=(), payment=(), usb=()',
      );
      next();
    },
  ];
}
