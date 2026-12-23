import { listingCodeSchema, listQuerySchema, mapQuerySchema } from '@gurihel/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errors.js';
import type { Policies } from '../../middleware/policy.js';
import { getProperty, listProperties, mapProperties } from './property.service.js';

export function propertyRoutes({ everyone }: Policies): Router {
  const router = Router();
  router.get('/', everyone, async (req, res) => {
    res.json(await listProperties(listQuerySchema.parse(req.query)));
  });
  router.get('/map', everyone, async (req, res) => {
    res.json(await mapProperties(mapQuerySchema.parse(req.query)));
  });
  router.get('/:code', everyone, async (req, res) => {
    const code = listingCodeSchema.safeParse(req.params.code);
    if (!code.success) throw new AppError('NOT_FOUND', 'This listing is not available.');
    res.json({ data: await getProperty(code.data), meta: {} });
  });
  return router;
}
