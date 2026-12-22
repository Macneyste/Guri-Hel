import type { ListQuery, MapQuery, Sort } from '@gurihel/shared';
import mongoose, { type QueryFilter, type Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../middleware/errors.js';
import { CityModel, DistrictModel } from '../locations/location.models.js';
import type { PropertyRecord } from './property.model.js';

export type PropertyFilter = QueryFilter<PropertyRecord>;

/**
 * `sanitizeFilter` turns every operator into a plain value. This marks one operator that our own
 * code wrote. Never pass an object that came from a request.
 */
const op = <Operator extends object>(operator: Operator) => mongoose.trusted(operator);

/** The one definition of a listing the public may see. Every public query starts from it. */
export function publiclyVisible(now = new Date()): PropertyFilter {
  return { status: 'published', expiresAt: op({ $gt: now }) };
}

/** Quoted words must all match. Without quotes MongoDB returns listings with any one of them. */
const everyWord = (text: string) =>
  text
    .replace(/["\\]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `"${word}"`)
    .join(' ');

type Filters = Omit<ListQuery, 'sort' | 'cursor' | 'limit'> & { sort?: Sort };

/**
 * Shared by the list, the map and the totals, so they can never disagree. Values were validated
 * as plain strings and numbers; the operators below are written here and never come from a client.
 */
export async function buildFilter(query: Filters | MapQuery): Promise<PropertyFilter | null> {
  const filter: PropertyFilter = publiclyVisible();

  if (query.city) {
    const city = await CityModel.findOne({ slug: query.city }).select('_id').lean();
    if (!city) return null;
    filter.city = city._id;
    if (query.district) {
      const district = await DistrictModel.findOne({ city: city._id, slug: query.district })
        .select('_id')
        .lean();
      if (!district) return null;
      filter.district = district._id;
    }
  }
  if (query.transaction) filter.transaction = query.transaction;
  if (query.type) filter.category = query.type;
  if (query.cadence) filter.cadence = query.cadence;
  if (query.bedrooms) filter.bedrooms = op({ $gte: query.bedrooms });
  if (query.bathrooms) filter.bathrooms = op({ $gte: query.bathrooms });
  if (query.livingRooms) filter.livingRooms = op({ $gte: query.livingRooms });
  if (query.kitchens) filter.kitchens = op({ $gte: query.kitchens });
  if (query.minArea !== undefined || query.maxArea !== undefined) {
    filter.areaM2 = op({
      ...(query.minArea !== undefined && { $gte: query.minArea }),
      ...(query.maxArea !== undefined && { $lte: query.maxArea }),
    });
  }
  if (query.furnished) filter.furnished = true;
  if (query.parking) filter.parking = true;
  if (query.q) filter.$text = op({ $search: everyWord(query.q) });

  const { minPrice, maxPrice } = query;
  const sort = 'sort' in query ? query.sort : undefined;
  if (minPrice !== undefined || maxPrice !== undefined || sort?.startsWith('price')) {
    // A nightly price and a monthly price are not comparable, so use one period.
    if (query.transaction === 'rent') filter.cadence = query.cadence ?? 'month';
    filter.priceMinor = op({
      ...(minPrice !== undefined && { $gte: minPrice * 100 }),
      ...(maxPrice !== undefined && { $lte: maxPrice * 100 }),
      ...(minPrice === undefined && maxPrice === undefined && { $gte: 0 }),
    });
  }
  if (query.bbox) {
    const [west, south, east, north] = query.bbox;
    filter.publicLocation = op({
      $geoWithin: {
        $geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [west, south],
              [east, south],
              [east, north],
              [west, north],
              [west, south],
            ],
          ],
        },
      },
    });
  }
  return filter;
}

const cursorSchema = z.strictObject({
  sort: z.string(),
  value: z.number(),
  id: z.string().regex(/^[0-9a-f]{24}$/),
});

const SORT_FIELD = {
  newest: 'publishedAt',
  price_asc: 'priceMinor',
  price_desc: 'priceMinor',
} as const;
const SORT_DIRECTION = { newest: -1, price_asc: 1, price_desc: -1 } as const;

export function sortStage(sort: Sort): Record<string, 1 | -1> {
  return { [SORT_FIELD[sort]]: SORT_DIRECTION[sort], _id: SORT_DIRECTION[sort] };
}

interface SortedRecord {
  _id: Types.ObjectId;
  publishedAt?: Date | null;
  priceMinor: number;
}

export function encodeCursor(sort: Sort, last: SortedRecord): string {
  const value = sort === 'newest' ? (last.publishedAt?.getTime() ?? 0) : last.priceMinor;
  return Buffer.from(JSON.stringify({ sort, value, id: last._id.toHexString() })).toString(
    'base64url',
  );
}

/** The id breaks ties, so listings with the same price or date are never skipped or repeated. */
export function afterCursor(
  sort: Sort,
  cursor: string,
  toId: (hex: string) => Types.ObjectId,
): PropertyFilter {
  let parsed;
  try {
    parsed = cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
  } catch {
    throw new AppError('BAD_REQUEST', 'The page marker is not valid.');
  }
  if (parsed.sort !== sort) throw new AppError('BAD_REQUEST', 'The page marker is not valid.');

  const field = SORT_FIELD[sort];
  const value = sort === 'newest' ? new Date(parsed.value) : parsed.value;
  const operator = SORT_DIRECTION[sort] === 1 ? '$gt' : '$lt';
  return {
    $or: [
      { [field]: op({ [operator]: value }) },
      { [field]: value, _id: op({ [operator]: toId(parsed.id) }) },
    ],
  };
}
