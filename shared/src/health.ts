import { z } from 'zod';

/** Health answers reveal only a state, never versions, hosts or provider details. */
export const healthResponseSchema = z.strictObject({
  data: z.strictObject({ status: z.enum(['ok', 'unavailable']) }),
  meta: z.strictObject({}),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
