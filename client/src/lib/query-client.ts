import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './http';

const WORTH_RETRYING = new Set(['PROVIDER_UNAVAILABLE', 'INTERNAL']);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) =>
        failures < 2 && error instanceof ApiError && WORTH_RETRYING.has(error.code),
    },
  },
});
