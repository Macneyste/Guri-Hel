import type { HealthResponse } from '@gurihel/shared';
import { Router } from 'express';

const answer = (status: HealthResponse['data']['status']): HealthResponse => ({
  data: { status },
  meta: {},
});

export function healthRoutes(isReady: () => Promise<boolean>): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/live', (_req, res) => {
    res.json(answer('ok'));
  });
  router.get('/ready', async (_req, res) => {
    const ready = await isReady();
    res.status(ready ? 200 : 503).json(answer(ready ? 'ok' : 'unavailable'));
  });
  return router;
}
