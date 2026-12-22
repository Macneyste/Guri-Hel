import type {
  ListingDetail,
  ListQuery,
  ListResponse,
  MapQuery,
  MapResponse,
} from '@gurihel/shared';
import mongoose from 'mongoose';
import { AppError } from '../../middleware/errors.js';
import { PropertyModel } from './property.model.js';
import {
  afterCursor,
  buildFilter,
  encodeCursor,
  publiclyVisible,
  sortStage,
  type PropertyFilter,
} from './property.search.js';
import { toCard, toDetail, toPin, type PropertyWithPlaces } from './property.serializer.js';

const MAX_QUERY_MS = 3_000;
const MAX_PINS = 500;

/** `sanitizeFilter` blocks operators by default. Only filters built by our own code pass here. */
const trusted = (filter: PropertyFilter) => mongoose.trusted(filter);
const find = (filter: PropertyFilter) =>
  PropertyModel.find(trusted(filter)).setOptions({ sanitizeFilter: false }).maxTimeMS(MAX_QUERY_MS);
const count = (filter: PropertyFilter) =>
  PropertyModel.countDocuments(trusted(filter))
    .setOptions({ sanitizeFilter: false })
    .maxTimeMS(MAX_QUERY_MS);

export async function listProperties(query: ListQuery): Promise<ListResponse> {
  const { sort, cursor, limit, ...filters } = query;
  const filter = await buildFilter({ ...filters, sort });
  if (!filter) return { data: [], meta: { total: 0, nextCursor: null } };

  const page = cursor
    ? {
        $and: [filter, afterCursor(sort, cursor, (hex) => new mongoose.Types.ObjectId(hex))],
      }
    : filter;
  const [total, records] = await Promise.all([
    count(filter),
    find(page)
      .sort(sortStage(sort))
      .limit(limit + 1)
      .populate(['city', 'district'])
      .lean<PropertyWithPlaces[]>(),
  ]);
  const visible = records.slice(0, limit);
  const last = visible.at(-1);
  return {
    data: visible.map(toCard),
    meta: {
      total,
      nextCursor: records.length > limit && last ? encodeCursor(sort, last) : null,
    },
  };
}

export async function mapProperties(query: MapQuery): Promise<MapResponse> {
  const filter = await buildFilter(query);
  if (!filter) return { data: { pins: [], clusters: [] }, meta: { total: 0, mode: 'pins' } };

  const total = await count(filter);
  if (total <= MAX_PINS) {
    const records = await find(filter)
      .select('code category priceMinor currency cadence publicLocation privacyMode')
      .limit(MAX_PINS)
      .lean();
    return { data: { pins: records.map(toPin), clusters: [] }, meta: { total, mode: 'pins' } };
  }

  // A cell is about 64 pixels wide at the requested zoom.
  const cell = 360 / 2 ** query.zoom / 4;
  const snap = (axis: 0 | 1) => ({
    $floor: { $divide: [{ $arrayElemAt: ['$publicLocation.coordinates', axis] }, cell] },
  });
  const average = (axis: 0 | 1) => ({
    $avg: { $arrayElemAt: ['$publicLocation.coordinates', axis] },
  });
  const groups = await PropertyModel.aggregate<{ count: number; lon: number; lat: number }>([
    { $match: filter },
    {
      $group: {
        _id: { x: snap(0), y: snap(1) },
        count: { $sum: 1 },
        lon: average(0),
        lat: average(1),
      },
    },
    { $sort: { count: -1, _id: 1 } },
    { $limit: MAX_PINS },
  ]).option({ maxTimeMS: MAX_QUERY_MS });
  return {
    data: {
      pins: [],
      clusters: groups.map((group) => ({
        count: group.count,
        center: { type: 'Point', coordinates: [group.lon, group.lat] },
      })),
    },
    meta: { total, mode: 'clusters' },
  };
}

export async function getProperty(code: string): Promise<ListingDetail> {
  const [record] = await find({ ...publiclyVisible(), code })
    .limit(1)
    .populate(['city', 'district'])
    .lean<PropertyWithPlaces[]>();
  if (!record) throw new AppError('NOT_FOUND', 'This listing is not available.');
  return toDetail(record);
}

/** Visible listings per city id. */
export async function countByCity(): Promise<Map<string, number>> {
  const groups = await PropertyModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $match: publiclyVisible() },
    { $group: { _id: '$city', count: { $sum: 1 } } },
  ]).option({ maxTimeMS: MAX_QUERY_MS });
  return new Map(groups.map((group) => [group._id.toHexString(), group.count]));
}
