import { errorResponseSchema, type ErrorCode } from '@gurihel/shared';
import axios from 'axios';
import type { z } from 'zod';

const http = axios.create({ baseURL: '/api/v1', timeout: 20_000 });

/** Carries a stable code that the interface translates. The server message is not shown. */
export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
    this.name = 'ApiError';
  }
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
    const body = axios.isAxiosError(error) && errorResponseSchema.safeParse(error.response?.data);
    if (body && body.success) throw new ApiError(body.data.error.code);
    throw new ApiError('PROVIDER_UNAVAILABLE');
  }
}

export const errorCode = (error: unknown): ErrorCode =>
  error instanceof ApiError ? error.code : 'INTERNAL';
