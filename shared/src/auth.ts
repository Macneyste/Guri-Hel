import { z } from 'zod';
import { roleSchema } from './permissions.js';

export const PASSWORD_MAX_LENGTH = 128;
export const STAFF_PASSWORD_MIN_LENGTH = 15;

export const localeSchema = z.enum(['so', 'en']);
/** People choose one of these when they register. An admin grants every other role. */
export const signupRoleSchema = z.enum(['customer', 'owner']);

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const nameSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[^\p{C}<>]+$/u);
const newPasswordSchema = z.string().min(12).max(PASSWORD_MAX_LENGTH);
const passwordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);
const secretTokenSchema = z.string().regex(/^[\w-]{43}$/);
/** Six digits from the authenticator app, or a recovery code such as "abcde-fghjk". */
export const mfaCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(\d{6}|[a-z2-9]{5}-[a-z2-9]{5})$/);
export const recordIdSchema = z.string().regex(/^[a-f0-9]{24}$/);

export const registerSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  role: signupRoleSchema.default('customer'),
  locale: localeSchema.default('so'),
});
export const loginSchema = z.strictObject({ email: emailSchema, password: passwordSchema });
export const mobileLoginSchema = loginSchema.extend({
  deviceName: z.string().trim().min(1).max(60).default('Android'),
});
export const mfaLoginSchema = z.strictObject({ code: mfaCodeSchema });
export const mobileMfaLoginSchema = mfaLoginSchema.extend({ challengeId: secretTokenSchema });
export const mobileRefreshSchema = z.strictObject({ refreshToken: secretTokenSchema });
export const emailOnlySchema = z.strictObject({ email: emailSchema });
export const verifyEmailSchema = z.strictObject({ token: secretTokenSchema });
export const resetPasswordSchema = z.strictObject({
  token: secretTokenSchema,
  password: newPasswordSchema,
});
export const changePasswordSchema = z.strictObject({
  currentPassword: passwordSchema,
  password: newPasswordSchema,
});
export const reauthenticateSchema = z.strictObject({
  password: passwordSchema,
  code: mfaCodeSchema.optional(),
});
export const updateProfileSchema = z
  .strictObject({ name: nameSchema.optional(), locale: localeSchema.optional() })
  .refine((value) => Object.keys(value).length > 0);

export const userSchema = z.strictObject({
  id: recordIdSchema,
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  role: roleSchema,
  locale: localeSchema,
  mfaEnabled: z.boolean(),
  /** True for staff who have not set up the second step. Staff pages stay closed until then. */
  mfaSetupRequired: z.boolean(),
});
export type User = z.infer<typeof userSchema>;

const answer = <Data extends z.ZodType>(data: Data) =>
  z.strictObject({ data, meta: z.strictObject({}) });

export const mfaRequiredSchema = z.strictObject({ mfaRequired: z.literal(true) });
export const webLoginResponseSchema = answer(
  z.union([z.strictObject({ user: userSchema }), mfaRequiredSchema]),
);
const accessSchema = z.strictObject({ accessToken: z.string(), accessExpiresAt: z.iso.datetime() });
export const mobileLoginResponseSchema = answer(
  z.union([
    accessSchema.extend({ refreshToken: secretTokenSchema, user: userSchema }),
    mfaRequiredSchema.extend({ challengeId: secretTokenSchema }),
  ]),
);
/** `refreshToken` is null when a repeated request arrives seconds after the first: keep the new one. */
export const mobileRefreshResponseSchema = answer(
  accessSchema.extend({ refreshToken: secretTokenSchema.nullable() }),
);
export const csrfResponseSchema = answer(z.strictObject({ csrfToken: z.string() }));
export const userResponseSchema = answer(userSchema);

export const sessionSchema = z.strictObject({
  id: recordIdSchema,
  device: z.string(),
  channel: z.enum(['web', 'mobile']),
  current: z.boolean(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
});
export type SessionInfo = z.infer<typeof sessionSchema>;
export const sessionsResponseSchema = answer(z.array(sessionSchema));

export const mfaSetupResponseSchema = answer(
  z.strictObject({ secret: z.string(), otpauthUrl: z.string() }),
);
export const recoveryCodesResponseSchema = answer(
  z.strictObject({
    recoveryCodes: z.array(z.string()),
    /** Only for the phone app: turning on the second step starts a new session. */
    tokens: accessSchema.extend({ refreshToken: secretTokenSchema }).optional(),
  }),
);

export const adminUserSchema = userSchema.extend({
  status: z.enum(['active', 'suspended']),
  createdAt: z.iso.datetime(),
});
export const adminUsersQuerySchema = z.strictObject({
  role: roleSchema.optional(),
  cursor: recordIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const adminUsersResponseSchema = z.strictObject({
  data: z.array(adminUserSchema),
  meta: z.strictObject({ nextCursor: recordIdSchema.nullable() }),
});
export const setRoleSchema = z.strictObject({ role: roleSchema });
export const auditQuerySchema = adminUsersQuerySchema.omit({ role: true });
export const auditResponseSchema = z.strictObject({
  data: z.array(
    z.strictObject({
      id: recordIdSchema,
      action: z.string(),
      actor: recordIdSchema.nullable(),
      target: recordIdSchema.nullable(),
      at: z.iso.datetime(),
      requestId: z.string(),
      details: z.record(z.string(), z.string()),
    }),
  ),
  meta: z.strictObject({ nextCursor: recordIdSchema.nullable() }),
});
