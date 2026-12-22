import { citiesResponseSchema, districtsResponseSchema, listResponseSchema } from '@gurihel/shared';
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { getJson } from '../../lib/http';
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
