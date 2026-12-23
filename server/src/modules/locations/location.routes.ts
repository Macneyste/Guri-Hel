import { slugSchema, type City } from '@gurihel/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errors.js';
import type { Policies } from '../../middleware/policy.js';
import { countByCity } from '../properties/property.service.js';
import { toPoint } from '../properties/property.serializer.js';
import { CityModel, DistrictModel } from './location.models.js';

export function locationRoutes({ everyone }: Policies): Router {
  const router = Router();
  router.get('/', everyone, async (_req, res) => {
    const [cities, counts] = await Promise.all([
      CityModel.find().sort({ slug: 1 }).lean(),
      countByCity(),
    ]);
    const data: City[] = cities.map((city) => ({
      slug: city.slug,
      name: { so: city.name.so, en: city.name.en },
      aliases: city.aliases,
      center: toPoint(city.center),
      listings: counts.get(city._id.toHexString()) ?? 0,
    }));
    res.json({ data, meta: {} });
  });
  router.get('/:slug/districts', everyone, async (req, res) => {
    const slug = slugSchema.safeParse(req.params.slug);
    const city = slug.success && (await CityModel.findOne({ slug: slug.data }).lean());
    if (!city) throw new AppError('NOT_FOUND', 'This city does not exist.');
    const districts = await DistrictModel.find({ city: city._id }).sort({ slug: 1 }).lean();
    res.json({
      data: districts.map(({ slug, name, center }) => ({
        slug,
        name: { so: name.so, en: name.en },
        center: center ? toPoint(center) : null,
      })),
      meta: {},
    });
  });
  return router;
}
