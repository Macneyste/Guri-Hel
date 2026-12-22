import type { ListingCard, ListingDetail, Localized, Pin, Point } from '@gurihel/shared';
import type { CityRecord, DistrictRecord } from '../locations/location.models.js';
import type { PropertyRecord } from './property.model.js';

export type PropertyWithPlaces = Omit<PropertyRecord, 'city' | 'district'> & {
  city: CityRecord;
  district: DistrictRecord;
};

const words = (value: { so: string; en: string }): Localized => ({ so: value.so, en: value.en });

export const toPoint = (value: { coordinates: number[] }): Point => {
  const [longitude, latitude] = value.coordinates;
  if (longitude === undefined || latitude === undefined)
    throw new Error('Broken point in database');
  return { type: 'Point', coordinates: [longitude, latitude] };
};

// Every field is named. A new private field can therefore never reach the public by accident.
export function toPin(
  record: Pick<
    PropertyRecord,
    'code' | 'category' | 'priceMinor' | 'currency' | 'cadence' | 'publicLocation' | 'privacyMode'
  >,
): Pin {
  return {
    code: record.code,
    category: record.category,
    priceMinor: record.priceMinor,
    currency: record.currency,
    cadence: record.cadence,
    publicLocation: toPoint(record.publicLocation),
    approximate: record.privacyMode !== 'exact',
  };
}

export function toCard(record: PropertyWithPlaces): ListingCard {
  return {
    ...toPin(record),
    slug: record.slug,
    title: words(record.title),
    transaction: record.transaction,
    city: { slug: record.city.slug, name: words(record.city.name) },
    district: { slug: record.district.slug, name: words(record.district.name) },
    areaM2: record.areaM2,
    bedrooms: record.bedrooms ?? null,
    bathrooms: record.bathrooms ?? null,
    publishedAt: (record.publishedAt ?? record.createdAt).toISOString(),
    demo: record.demo,
  };
}

export function toDetail(record: PropertyWithPlaces): ListingDetail {
  return {
    ...toCard(record),
    description: words(record.description),
    livingRooms: record.livingRooms ?? null,
    kitchens: record.kitchens ?? null,
    floors: record.floors ?? null,
    furnished: record.furnished,
    parking: record.parking,
    updatedAt: record.updatedAt.toISOString(),
  };
}
