import { z } from 'zod';

export const TRANSACTIONS = ['rent', 'sale'] as const;
export const CATEGORIES = [
  'house',
  'apartment',
  'room',
  'villa',
  'shop',
  'office',
  'hotel',
  'warehouse',
  'land',
  'farm',
] as const;
/** "total" is the price of a sale. The others are rental periods. */
export const CADENCES = ['month', 'night', 'total'] as const;
export const PRIVACY_MODES = ['exact', 'approximate', 'after_viewing'] as const;
export const LISTING_STATUSES = [
  'draft',
  'pending_review',
  'rejected',
  'approved',
  'published',
  'rented',
  'sold',
  'expired',
  'suspended',
  'archived',
] as const;
export const SORTS = ['newest', 'price_asc', 'price_desc'] as const;

export type Transaction = (typeof TRANSACTIONS)[number];
export type Category = (typeof CATEGORIES)[number];
export type Cadence = (typeof CADENCES)[number];
export type PrivacyMode = (typeof PRIVACY_MODES)[number];
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export type Sort = (typeof SORTS)[number];

export const slugSchema = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const listingCodeSchema = z.string().regex(/^GH-\d{6}$/);

const wholeNumber = (max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number)
    .pipe(z.number().max(max));

const MAX_BBOX_DEGREES = 30;

/** "west,south,east,north" in degrees. */
export const bboxSchema = z
  .string()
  .max(100)
  .regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/)
  .transform((text) => text.split(',').map(Number) as [number, number, number, number])
  .refine(
    ([west, south, east, north]) =>
      west >= -180 &&
      east <= 180 &&
      south >= -90 &&
      north <= 90 &&
      west < east &&
      south < north &&
      east - west <= MAX_BBOX_DEGREES &&
      north - south <= MAX_BBOX_DEGREES,
    'The area is not valid or is too large.',
  );

const filterShape = {
  city: slugSchema.optional(),
  district: slugSchema.optional(),
  transaction: z.enum(TRANSACTIONS).optional(),
  type: z.enum(CATEGORIES).optional(),
  cadence: z.enum(CADENCES).optional(),
  /** Whole currency units. The server turns them into cents. */
  minPrice: wholeNumber(100_000_000).optional(),
  maxPrice: wholeNumber(100_000_000).optional(),
  bedrooms: wholeNumber(20).optional(),
  bathrooms: wholeNumber(20).optional(),
  livingRooms: wholeNumber(20).optional(),
  kitchens: wholeNumber(20).optional(),
  /** Square metres. */
  minArea: wholeNumber(100_000_000).optional(),
  maxArea: wholeNumber(100_000_000).optional(),
  furnished: z.literal('true').optional(),
  parking: z.literal('true').optional(),
  q: z.string().trim().min(2).max(80).optional(),
  bbox: bboxSchema.optional(),
};

interface FilterRules {
  minArea?: number | undefined;
  maxArea?: number | undefined;
  transaction?: Transaction | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  district?: string | undefined;
  city?: string | undefined;
  sort?: Sort | undefined;
}

function checkFilters(value: FilterRules, context: z.RefinementCtx) {
  const usesPrice =
    value.minPrice !== undefined || value.maxPrice !== undefined || value.sort?.startsWith('price');
  if (usesPrice && !value.transaction) {
    context.addIssue({
      code: 'custom',
      path: ['transaction'],
      message: 'Choose rent or sale before comparing prices.',
    });
  }
  if (
    value.minPrice !== undefined &&
    value.maxPrice !== undefined &&
    value.minPrice > value.maxPrice
  ) {
    context.addIssue({
      code: 'custom',
      path: ['minPrice'],
      message: 'The minimum price is above the maximum.',
    });
  }
  if (value.minArea !== undefined && value.maxArea !== undefined && value.minArea > value.maxArea) {
    context.addIssue({
      code: 'custom',
      path: ['minArea'],
      message: 'The smallest area is above the largest.',
    });
  }
  if (value.district && !value.city) {
    context.addIssue({ code: 'custom', path: ['city'], message: 'Choose a city first.' });
  }
}

export const listQuerySchema = z
  .strictObject({
    ...filterShape,
    sort: z.enum(SORTS).default('newest'),
    cursor: z.string().max(300).optional(),
    limit: wholeNumber(50).pipe(z.number().min(1)).default(20),
  })
  .superRefine(checkFilters);
export type ListQuery = z.infer<typeof listQuerySchema>;

export const mapQuerySchema = z
  .strictObject({
    ...filterShape,
    zoom: z
      .string()
      .regex(/^\d{1,2}(\.\d+)?$/)
      .transform(Number)
      .pipe(z.number().max(22))
      .default(6),
  })
  .superRefine(checkFilters);
export type MapQuery = z.infer<typeof mapQuerySchema>;

const localizedSchema = z.strictObject({ so: z.string(), en: z.string() });
export type Localized = z.infer<typeof localizedSchema>;

/** Always [longitude, latitude]. */
export const pointSchema = z.strictObject({
  type: z.literal('Point'),
  coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
});
export type Point = z.infer<typeof pointSchema>;

const placeSchema = z.strictObject({ slug: slugSchema, name: localizedSchema });

export const pinSchema = z.strictObject({
  code: listingCodeSchema,
  category: z.enum(CATEGORIES),
  priceMinor: z.int().nonnegative(),
  currency: z.literal('USD'),
  cadence: z.enum(CADENCES),
  publicLocation: pointSchema,
  approximate: z.boolean(),
});
export type Pin = z.infer<typeof pinSchema>;

export const cardSchema = pinSchema.extend({
  slug: slugSchema,
  title: localizedSchema,
  transaction: z.enum(TRANSACTIONS),
  city: placeSchema,
  district: placeSchema,
  areaM2: z.number().positive(),
  bedrooms: z.int().nonnegative().nullable(),
  bathrooms: z.int().nonnegative().nullable(),
  publishedAt: z.iso.datetime(),
  demo: z.boolean(),
});
export type ListingCard = z.infer<typeof cardSchema>;

export const detailSchema = cardSchema.extend({
  description: localizedSchema,
  livingRooms: z.int().nonnegative().nullable(),
  kitchens: z.int().nonnegative().nullable(),
  floors: z.int().positive().nullable(),
  furnished: z.boolean(),
  parking: z.boolean(),
  updatedAt: z.iso.datetime(),
});
export type ListingDetail = z.infer<typeof detailSchema>;

const clusterSchema = z.strictObject({ count: z.int().positive(), center: pointSchema });
export type Cluster = z.infer<typeof clusterSchema>;

export const listResponseSchema = z.strictObject({
  data: z.array(cardSchema),
  meta: z.strictObject({ total: z.int().nonnegative(), nextCursor: z.string().nullable() }),
});
export type ListResponse = z.infer<typeof listResponseSchema>;

export const mapResponseSchema = z.strictObject({
  data: z.strictObject({ pins: z.array(pinSchema), clusters: z.array(clusterSchema) }),
  meta: z.strictObject({ total: z.int().nonnegative(), mode: z.enum(['pins', 'clusters']) }),
});
export type MapResponse = z.infer<typeof mapResponseSchema>;

export const detailResponseSchema = z.strictObject({
  data: detailSchema,
  meta: z.strictObject({}),
});

export const citySchema = placeSchema.extend({
  aliases: z.array(z.string()),
  center: pointSchema,
  /** How many listings the public can see in this city now. */
  listings: z.int().nonnegative(),
});
export type City = z.infer<typeof citySchema>;
export const citiesResponseSchema = z.strictObject({
  data: z.array(citySchema),
  meta: z.strictObject({}),
});
/** Null when nobody has given the district a place on the map yet. */
export const districtSchema = placeSchema.extend({ center: pointSchema.nullable() });
export type District = z.infer<typeof districtSchema>;
export const districtsResponseSchema = z.strictObject({
  data: z.array(districtSchema),
  meta: z.strictObject({}),
});
