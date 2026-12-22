import { LISTING_STATUSES, PRIVACY_MODES, type ListingStatus, type Point } from '@gurihel/shared';
import mongoose from 'mongoose';
import type { Env } from '../config/env.js';
import { CityModel, DistrictModel } from '../modules/locations/location.models.js';
import { PropertyModel } from '../modules/properties/property.model.js';
import { publicLocation } from '../modules/properties/public-location.js';
import { CITIES, KINDS } from './seed-data.js';

const FIRST_CODE = 100;
const LISTING_COUNT = 90;
const DAY_MS = 86_400_000;

/** The same numbers on every run, so running the seed twice changes nothing visible. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function at<Item>(items: readonly Item[], index: number): Item {
  const item = items[index % items.length];
  if (item === undefined) throw new Error('The seed list is empty.');
  return item;
}

const slugify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function assertDevelopmentDatabase(env: Env, databaseName: string | undefined): void {
  if (env.isProduction) throw new Error('The seed never runs in production.');
  if (!databaseName || !/_(dev|test)$/.test(databaseName)) {
    throw new Error('The seed runs only on a database whose name ends in _dev or _test.');
  }
}

export async function runSeed(env: Env): Promise<{ cities: number; listings: number }> {
  assertDevelopmentDatabase(env, mongoose.connection.db?.databaseName);
  await Promise.all([CityModel.init(), DistrictModel.init(), PropertyModel.init()]);

  await CityModel.bulkWrite(
    CITIES.map(({ slug, name, aliases, center }) => ({
      updateOne: {
        filter: { slug },
        update: {
          $set: { name, aliases, center: { type: 'Point' as const, coordinates: center } },
        },
        upsert: true,
      },
    })),
  );
  const cityIds = new Map(
    (await CityModel.find().select('slug').lean()).map((record) => [record.slug, record._id]),
  );
  const districts = CITIES.flatMap((entry) =>
    entry.districts.map((name) => ({ city: cityIds.get(entry.slug), slug: slugify(name), name })),
  );
  await DistrictModel.bulkWrite(
    districts.flatMap(({ city, slug, name }) =>
      city
        ? [
            {
              updateOne: {
                filter: { city, slug },
                update: { $set: { name: { so: name, en: name } } },
                upsert: true,
              },
            },
          ]
        : [],
    ),
  );
  const districtIds = new Map(
    (await DistrictModel.find().lean()).map((record) => [
      `${record.city.toHexString()}/${record.slug}`,
      record._id,
    ]),
  );

  const random = createRandom(130);
  const between = (min: number, max: number) => Math.round(min + random() * (max - min));
  const now = Date.now();

  const listings = Array.from({ length: LISTING_COUNT }, (_item, index) => {
    const code = `GH-${String(FIRST_CODE + index).padStart(6, '0')}`;
    // The example listing from the brief has fixed values.
    const isExample = code === 'GH-000130';
    // Half of the listings are in the two largest demo cities.
    const place =
      isExample || index % 4 === 1 ? at(CITIES, 1) : at(CITIES, index % 4 === 0 ? 0 : index);
    const kind = isExample ? at(KINDS, 0) : at(KINDS, index);
    const deal = isExample ? at(kind.prices, 0) : at(kind.prices, Math.floor(index / KINDS.length));
    const districtName = isExample ? 'Hodan' : at(place.districts, between(0, 9));
    // Every status appears, and most listings are published.
    const status: ListingStatus =
      isExample || index % 3 !== 2 ? 'published' : at(LISTING_STATUSES, Math.floor(index / 3));
    const privacyMode = isExample ? 'exact' : at(PRIVACY_MODES, index);
    const privateLocation: Point = {
      type: 'Point',
      coordinates: [
        place.center[0] + (random() - 0.5) * 0.03,
        place.center[1] + (random() - 0.5) * 0.03,
      ],
    };
    const publishedAt = new Date(now - (isExample ? 1 : between(1, 40)) * DAY_MS);
    const title = {
      so: `${kind.name.so} ku yaalla ${districtName}, ${place.name.so}`,
      en: `${kind.name.en} in ${districtName}, ${place.name.en}`,
    };
    const city = cityIds.get(place.slug);
    const district = city && districtIds.get(`${city.toHexString()}/${slugify(districtName)}`);
    if (!city || !district) throw new Error(`Unknown place for ${code}`);

    const bedrooms = kind.category === 'room' || kind.category === 'hotel' ? 1 : between(2, 6);
    const rooms = isExample
      ? { bedrooms: 4, bathrooms: 2, livingRooms: 1, kitchens: 1, floors: 1 }
      : {
          bedrooms,
          bathrooms: Math.max(1, Math.floor(bedrooms / 2)),
          livingRooms: 1,
          kitchens: 1,
          floors: 1,
        };

    return {
      code,
      slug: `${slugify(title.en)}-${code.slice(3)}`,
      title,
      description: {
        so: `Xog tijaabo ah. ${title.so}. Hantidani ma jirto, waxaana loo sameeyay tijaabo.`,
        en: `Demo data. ${title.en}. This listing is not real and exists only for testing.`,
      },
      transaction: deal.transaction,
      category: kind.category,
      priceMinor: isExample ? 43_500 : between(deal.range[0] / 5, deal.range[1] / 5) * 500,
      currency: 'USD' as const,
      cadence: deal.cadence,
      city,
      district,
      privacyMode,
      privateLocation,
      privateAddress: `TIJAABO-SIR-${code}`,
      publicLocation: publicLocation(
        privateLocation,
        privacyMode,
        code,
        env.secrets.LOCATION_PRIVACY_SECRET,
      ),
      areaM2: isExample ? 400 : between(...kind.area),
      ...(kind.rooms && rooms),
      furnished: !isExample && kind.rooms && random() > 0.6,
      parking: !isExample && random() > 0.5,
      status,
      publishedAt,
      expiresAt: new Date(
        status === 'expired' ? now - DAY_MS : publishedAt.getTime() + 60 * DAY_MS,
      ),
      demo: true,
    };
  });

  await PropertyModel.bulkWrite(
    listings.map(({ code, ...listing }) => ({
      updateOne: { filter: { code }, update: { $set: listing }, upsert: true },
    })),
  );
  return { cities: CITIES.length, listings: listings.length };
}
