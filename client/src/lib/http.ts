import { csrfResponseSchema, errorResponseSchema, type ErrorCode } from '@gurihel/shared';
import axios from 'axios';
import type { z } from 'zod';

const http = axios.create({ baseURL: '/api/v1', timeout: 20_000 });

/** Carries a stable code that the interface translates. The server message is not shown. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    /** Seconds to wait, when the server asked for a pause. */
    readonly retryAfter?: number,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

function toApiError(error: unknown): ApiError {
  const response = axios.isAxiosError(error) ? error.response : undefined;
  const body = errorResponseSchema.safeParse(response?.data);
  if (!body.success) return new ApiError('PROVIDER_UNAVAILABLE');
  const seconds = Number(response?.headers['retry-after']);
  return new ApiError(body.data.error.code, seconds > 0 ? seconds : undefined);
}

export async function getJson<Schema extends z.ZodType>(
  schema: Schema,
  path: string,
  options: { params?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<z.infer<Schema>> {
  try {
    const response = await http.get<unknown>(path, options);
    return schema.parse(response.data);
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw toApiError(error);
  }
}

type Method = 'POST' | 'PATCH' | 'DELETE';

// The token stays in memory. It belongs to the session, so it is asked for again after a change.
let csrf: Promise<string> | undefined;
export function forgetCsrf(): void {
  csrf = undefined;
}
async function readCsrf(): Promise<string> {
  const { data } = await getJson(csrfResponseSchema, '/auth/csrf');
  return data.csrfToken;
}

async function change(method: Method, url: string, data?: unknown): Promise<unknown> {
  for (let attempt = 1; ; attempt += 1) {
    csrf ??= readCsrf();
    try {
      const token = await csrf;
      const headers = { 'X-CSRF-Token': token };
      return (await http.request<unknown>({ method, url, data, headers })).data;
    } catch (error) {
      const failure = error instanceof ApiError ? error : toApiError(error);
      // Another tab can sign in or out. The refused request did nothing, so once more is safe.
      forgetCsrf();
      if (failure.code !== 'CSRF_FAILED' || attempt > 1) throw failure;
    }
  }
}

let refreshing: Promise<unknown> | undefined;
/** Several requests can notice the end of the short access time together. One of them renews it. */
function refresh(): Promise<unknown> {
  refreshing ??= change('POST', '/auth/refresh').finally(() => (refreshing = undefined));
  return refreshing;
}

async function withSession<Result>(work: () => Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'UNAUTHENTICATED') throw error;
    await refresh();
    return work();
  }
}

/** Reads something that belongs to the signed-in person. */
export const getPrivate = <Schema extends z.ZodType>(
  schema: Schema,
  path: string,
  options: { signal?: AbortSignal } = {},
) => withSession(() => getJson(schema, path, options));

/** Changes something for the signed-in person. */
export const sendPrivate = (method: Method, path: string, data?: unknown) =>
  withSession(() => change(method, path, data));

/** A change before sign-in, such as the sign-in itself. */
export const sendPublic = (path: string, data: unknown) => change('POST', path, data);

export const errorCode = (error: unknown): ErrorCode =>
  error instanceof ApiError ? error.code : 'INTERNAL';
