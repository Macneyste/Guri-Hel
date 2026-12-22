import {
  citiesResponseSchema,
  detailResponseSchema,
  districtsResponseSchema,
  listResponseSchema,
  mapResponseSchema,
  type ListingCard,
} from '@gurihel/shared';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { PropertyModel } from '../src/modules/properties/property.model.js';
import { assertDevelopmentDatabase, runSeed } from '../src/scripts/seed-run.js';

const env = loadEnv({
  NODE_ENV: 'test',
  MONGODB_URI:
    process.env.MONGODB_SEARCH_TEST_URI ??
    'mongodb://127.0.0.1:27018/gurihel_search_test?replicaSet=rs0',
});
const app = createApp({
  env,
  logger: createLogger(env),
  isReady: () => Promise.resolve(true),
});
const get = (path: string, query: Record<string, string> = {}) =>
  request(app).get(`/api/v1${path}`).query(query);

async function listAll(query: Record<string, string>) {
  const found: ListingCard[] = [];
  let cursor: string | null = null;
  do {
    const res = await get('/properties', { ...query, limit: '7', ...(cursor && { cursor }) });
    expect(res.status).toBe(200);
    const page = listResponseSchema.parse(res.body);
    found.push(...page.data);
    cursor = page.meta.nextCursor;
  } while (cursor);
  return found;
}

beforeAll(async () => {
  await connectDatabase(env);
  await mongoose.connection.dropDatabase();
  await runSeed(env);
});
afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
});

describe('seed', () => {
  it('gives the same result when it runs twice', async () => {
    const before = await PropertyModel.find().sort('code').select('code priceMinor title').lean();
    await runSeed(env);
    const after = await PropertyModel.find().sort('code').select('code priceMinor title').lean();
    expect(after).toEqual(before);
    expect(after.length).toBeGreaterThanOrEqual(60);
  });

  it('covers every category, status and privacy mode', async () => {
    expect(await PropertyModel.distinct('category')).toHaveLength(10);
    expect(await PropertyModel.distinct('status')).toHaveLength(10);
    expect(await PropertyModel.distinct('privacyMode')).toHaveLength(3);
  });

  it('refuses production and databases without a development name', () => {
    expect(() => assertDevelopmentDatabase({ ...env, isProduction: true }, 'x_dev')).toThrow();
    expect(() => assertDevelopmentDatabase(env, 'gurihel')).toThrow();
  });
});

describe('finding a listing', () => {
  it('finds GH-000130 through Garoowe, Kiro, Guri in the list and on the map', async () => {
    const query = { city: 'garoowe', transaction: 'rent', type: 'house' };
    const list = listResponseSchema.parse((await get('/properties', query)).body);
    const map = mapResponseSchema.parse((await get('/properties/map', query)).body);

    expect(list.data.find((card) => card.code === 'GH-000130')).toMatchObject({
      priceMinor: 43_500,
      cadence: 'month',
      areaM2: 400,
      bedrooms: 4,
      bathrooms: 2,
      district: { slug: 'hodan' },
    });
    expect(map.data.pins.map((pin) => pin.code)).toContain('GH-000130');
  });

  it.each([
    {},
    { city: 'muqdisho' },
    { transaction: 'sale' },
    { transaction: 'rent', maxPrice: '300' },
    { type: 'land' },
    { bedrooms: '3' },
    { furnished: 'true' },
    { q: 'Garoowe' },
    { livingRooms: '1', kitchens: '1' },
    { minArea: '100', maxArea: '400' },
    { bbox: '48.3,8.2,48.7,8.6' },
  ])('gives the list and the map the same listings for %j', async (query) => {
    const cards = await listAll(query);
    const list = listResponseSchema.parse((await get('/properties', query)).body);
    const map = mapResponseSchema.parse((await get('/properties/map', query)).body);
    expect(cards.length).toBeGreaterThan(0);
    expect(list.meta.total).toBe(cards.length);
    expect(map.meta.total).toBe(cards.length);
    expect(map.data.pins.map((pin) => pin.code).sort()).toEqual(
      cards.map((card) => card.code).sort(),
    );
  });

  it('keeps to the floor area and to listings that hold every word', async () => {
    for (const card of await listAll({ minArea: '100', maxArea: '400' })) {
      expect(card.areaM2).toBeGreaterThanOrEqual(100);
      expect(card.areaM2).toBeLessThanOrEqual(400);
    }
    const words = await listAll({ q: 'guri hodan garoowe' });
    expect(words.map((card) => card.code)).toContain('GH-000130');
    for (const card of words) expect(card.title.so).toMatch(/Hodan, Garoowe/);
  });

  it('opens in Mogadishu, with its twenty districts and most of the listings', async () => {
    const districts = districtsResponseSchema.parse((await get('/cities/muqdisho/districts')).body);
    expect(districts.data).toHaveLength(20);
    expect(districts.data.find((district) => district.slug === 'hodan')?.center).not.toBeNull();
    const inCity = await listAll({ city: 'muqdisho' });
    expect(inCity.length).toBeGreaterThan((await listAll({})).length / 2);
    // Every kind of property can be found in the launch city.
    expect(new Set(inCity.map((card) => card.category)).size).toBe(10);
  });

  it('returns nothing for a city that does not exist', async () => {
    const res = await get('/properties', { city: 'nowhere' });
    expect(listResponseSchema.parse(res.body).meta.total).toBe(0);
  });

  it.each(['newest', 'price_asc', 'price_desc'])(
    'pages through %s without gaps, repeats or disorder',
    async (sort) => {
      const cards = await listAll({ transaction: 'rent', sort });
      expect(new Set(cards.map((card) => card.code)).size).toBe(cards.length);
      const values = cards.map((card) =>
        sort === 'newest' ? Date.parse(card.publishedAt) : card.priceMinor,
      );
      expect(values).toEqual([...values].sort((a, b) => (sort === 'price_asc' ? a - b : b - a)));
      // Prices are compared only within one period.
      if (sort !== 'newest') expect(new Set(cards.map((card) => card.cadence)).size).toBe(1);
    },
  );

  it('lists cities with the number of visible listings, and their districts', async () => {
    const cities = citiesResponseSchema.parse((await get('/cities')).body).data;
    expect(cities).toHaveLength(14);
    const total = listResponseSchema.parse((await get('/properties')).body).meta.total;
    expect(cities.reduce((sum, city) => sum + city.listings, 0)).toBe(total);

    const districts = districtsResponseSchema.parse((await get('/cities/garoowe/districts')).body);
    expect(districts.data.map((district) => district.slug)).toContain('hodan');
    expect((await get('/cities/nowhere/districts')).status).toBe(404);
  });

  it('groups listings into clusters when there are too many pins', async () => {
    const [example] = await PropertyModel.find({ code: 'GH-000130' })
      .select('+privateLocation')
      .lean();
    if (!example) throw new Error('The example listing is missing.');
    const { _id, ...rest } = example;
    expect(_id).toBeDefined();
    await PropertyModel.insertMany(
      Array.from({ length: 501 }, (_item, index) => ({
        ...rest,
        code: `GH-9${String(index).padStart(5, '0')}`,
        slug: `extra-${index}`,
      })),
    );
    try {
      const query = { city: 'garoowe', zoom: '14' };
      const map = mapResponseSchema.parse((await get('/properties/map', query)).body);
      const list = listResponseSchema.parse((await get('/properties', { city: 'garoowe' })).body);
      expect(map.meta.mode).toBe('clusters');
      expect(map.meta.total).toBe(list.meta.total);
      expect(map.data.clusters.reduce((sum, cluster) => sum + cluster.count, 0)).toBe(
        list.meta.total,
      );
    } finally {
      await PropertyModel.deleteMany({ slug: /^extra-/ });
    }
  });
});

describe('what the public must never see', () => {
  it('hides every listing that is not published or has expired', async () => {
    const all = await PropertyModel.find().lean();
    const now = Date.now();
    const visible = new Set((await listAll({})).map((card) => card.code));
    const answers = await Promise.all(all.map(({ code }) => get(`/properties/${code}`)));
    for (const [index, { code, status, expiresAt }] of all.entries()) {
      const isPublic = status === 'published' && (expiresAt?.getTime() ?? 0) > now;
      expect(visible.has(code), code).toBe(isPublic);
      expect(answers[index]?.status, code).toBe(isPublic ? 200 : 404);
    }
  });

  it('hides a published listing the moment it expires', async () => {
    const original = await PropertyModel.findOne({ code: 'GH-000130' }).lean();
    await PropertyModel.updateOne({ code: 'GH-000130' }, { expiresAt: new Date(Date.now() - 1) });
    try {
      expect((await get('/properties/GH-000130')).status).toBe(404);
    } finally {
      await PropertyModel.updateOne({ code: 'GH-000130' }, { expiresAt: original?.expiresAt });
    }
  });

  it('never returns a private address or a restricted exact position', async () => {
    const secrets = await PropertyModel.find()
      .select('+privateLocation +privateAddress code privacyMode')
      .lean();
    const cards = await listAll({});
    const bodies = await Promise.all([
      get('/properties', { limit: '50' }),
      get('/properties/map'),
      ...cards.map((card) => get(`/properties/${card.code}`)),
    ]);
    const text = bodies.map((res) => res.text).join('\n');
    detailResponseSchema.parse(bodies.at(-1)?.body);

    expect(text).not.toMatch(/private|TIJAABO-SIR/);
    for (const { privacyMode, privateLocation } of secrets) {
      if (privacyMode === 'exact') continue;
      for (const degree of privateLocation.coordinates) expect(text).not.toContain(String(degree));
    }
  });

  it('does not match a tiny area around a hidden exact position', async () => {
    const hidden = await PropertyModel.findOne({ status: 'published', privacyMode: 'approximate' })
      .select('+privateLocation code')
      .lean();
    const [longitude = 0, latitude = 0] = hidden?.privateLocation.coordinates ?? [];
    const near = 0.0005;
    const bbox = [longitude - near, latitude - near, longitude + near, latitude + near].join(',');
    const map = mapResponseSchema.parse((await get('/properties/map', { bbox })).body);
    expect(map.data.pins.map((pin) => pin.code)).not.toContain(hidden?.code);
  });
});

describe('hostile input', () => {
  it.each([
    'city[$ne]=x',
    'city[]=garoowe&city[]=muqdisho',
    'transaction=barter',
    'status=draft',
    'sort=ownerId',
    'limit=5000',
    'limit=0',
    'minPrice=1',
    'transaction=rent&minPrice=900&maxPrice=100',
    'district=hodan',
    'bbox=1,2,3',
    'bbox=-180,-90,180,90',
    'q=x',
    `q=${'a'.repeat(200)}`,
    '$where=1',
  ])('refuses ?%s', async (query) => {
    const res = await request(app).get(`/api/v1/properties?${query}`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it.each([
    'nonsense',
    Buffer.from('{"sort":"newest","value":{"$gt":0},"id":"x"}').toString('base64url'),
    Buffer.from(`{"sort":"price_asc","value":1,"id":"${'a'.repeat(24)}"}`).toString('base64url'),
  ])('refuses a forged page marker', async (cursor) => {
    expect((await get('/properties', { cursor })).status).toBe(400);
  });

  it('treats text search input as words only', async () => {
    for (const q of ['{"$gt":""}', '""', '-guri', '.*', '(a+)+$', '$where']) {
      expect((await get('/properties', { q })).status).toBe(200);
    }
  });

  it('turns an operator object from a careless query into a harmless value', async () => {
    const hostile = { code: { $ne: null } } as unknown as { code: string };
    await expect(PropertyModel.find(hostile).lean()).rejects.toThrow(/Cast/);
  });

  it('answers 404 for a listing code of the wrong shape', async () => {
    expect((await get('/properties/$ne')).status).toBe(404);
  });
});
