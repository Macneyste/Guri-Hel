import { detailResponseSchema } from '@gurihel/shared';
import { queryOptions } from '@tanstack/react-query';
import { getJson } from '../../lib/http';

export const listingQuery = (code: string) =>
  queryOptions({
    queryKey: ['listing', code],
    queryFn: ({ signal }) => getJson(detailResponseSchema, `/properties/${code}`, { signal }),
  });
