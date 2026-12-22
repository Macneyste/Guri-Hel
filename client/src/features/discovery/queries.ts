import {
  citiesResponseSchema,
  districtsResponseSchema,
  listResponseSchema,
  mapResponseSchema,
} from '@gurihel/shared';
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { getJson } from '../../lib/http';
import { toBbox, type Camera } from '../map/map-data';
import type { Filters } from './filters';

export const citiesQuery = queryOptions({
  queryKey: ['cities'],
  queryFn: ({ signal }) => getJson(citiesResponseSchema, '/cities', { signal }),
  select: (response) => response.data,
});

export const districtsQuery = (city: string | undefined) =>
  queryOptions({
    queryKey: ['districts', city],
    queryFn: ({ signal }) =>
      getJson(districtsResponseSchema, `/cities/${city ?? ''}/districts`, { signal }),
    enabled: Boolean(city),
    select: (response) => response.data,
  });

/** The key holds the filters, so a late answer to an old search can never replace a newer one. */
export const listingsQuery = (filters: Filters) =>
  infiniteQueryOptions({
    queryKey: ['listings', filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      getJson(listResponseSchema, '/properties', {
        signal,
        params: { ...filters, ...(pageParam && { cursor: pageParam }) },
      }),
    getNextPageParam: (page) => page.meta.nextCursor,
    placeholderData: keepPreviousData,
  });

/** Same filters as the list. Without a searched area, only the visible part of the map is asked for. */
export const mapQuery = (search: Filters, camera: Camera | undefined) => {
  // Pins have no order, so another sort must not ask for them again.
  const filters = { ...search };
  delete filters.sort;
  const bbox = filters.bbox ?? (camera && toBbox(camera));
  const params = {
    ...filters,
    ...(bbox && { bbox }),
    zoom: String(Math.floor(camera?.zoom ?? 5)),
  };
  return queryOptions({
    queryKey: ['map', params],
    queryFn: ({ signal }) => getJson(mapResponseSchema, '/properties/map', { signal, params }),
    enabled: camera !== undefined,
    placeholderData: keepPreviousData,
  });
};
