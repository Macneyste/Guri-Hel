import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const MIN_SECRET_LENGTH = 32;
const SECRET_NAMES = [
  'JWT_ACCESS_SECRET',
  'CSRF_SECRET',
  'MFA_ENCRYPTION_KEY',
  'LOCATION_PRIVACY_SECRET',
  'ANALYTICS_HASH_SECRET',
] as const;
type SecretName = (typeof SECRET_NAMES)[number];

/** Secrets that can be replaced without ending every session: the old value still verifies. */
const ROTATING_NAMES = ['JWT_ACCESS_SECRET', 'CSRF_SECRET', 'MFA_ENCRYPTION_KEY'] as const;

const PLACEHOLDER = /change[-_ ]?me|example|placeholder|secret123|your[-_ ]/i;

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');
const optionalSecret = z.string().min(MIN_SECRET_LENGTH).optional();

/** True for "https://host" with no path, wildcard or trailing slash. */
const isExactOrigin = (value: string) =>
  /^https?:/.test(value) && URL.parse(value)?.origin === value;

const originList = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().refine(isExactOrigin, 'must be exact http(s) origins')));

const rawSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).optional(),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//)
    .optional(),
  PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }).optional(),
  CLIENT_URL: z.url({ protocol: /^https?$/ }).optional(),
  CORS_ORIGINS: originList,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(12).max(64).default(12),
  JWT_ACCESS_SECRET: optionalSecret,
  CSRF_SECRET: optionalSecret,
  MFA_ENCRYPTION_KEY: optionalSecret,
  LOCATION_PRIVACY_SECRET: optionalSecret,
  ANALYTICS_HASH_SECRET: optionalSecret,
  JWT_ACCESS_SECRET_PREVIOUS: optionalSecret,
  CSRF_SECRET_PREVIOUS: optionalSecret,
  MFA_ENCRYPTION_KEY_PREVIOUS: optionalSecret,
  MOBILE_AUTH_ENABLED: flag.optional(),
  BREACHED_PASSWORD_CHECK: flag.default(false),
  RATE_LIMIT_MULTIPLIER: z.coerce.number().min(0.1).max(100).default(1),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().max(200).optional(),
});

const DEV_APP_URL = 'http://localhost:5173';
const DEV_MONGODB_URI = 'mongodb://127.0.0.1:27018/gurihel_dev?replicaSet=rs0';

export interface Env {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  port: number;
  logLevel: 'silent' | 'error' | 'warn' | 'info' | 'debug';
  mongodbUri: string;
  publicAppUrl: string;
  clientUrl: string;
  corsOrigins: string[];
  trustProxyHops: number;
  passwordMinLength: number;
  secrets: Record<SecretName, string>;
  previousSecrets: Partial<Record<SecretName, string>>;
  /** Sign-in routes that return tokens to the phone app. */
  mobileAuthEnabled: boolean;
  breachedPasswordCheck: boolean;
  rateLimitMultiplier: number;
  /** Missing in development, where messages are saved as files and never sent. */
  smtp?: { host: string; port: number; from: string; user?: string; password?: string };
  /** Secrets that were missing in development and generated for this process only. */
  generatedSecrets: SecretName[];
}

/** Lists setting names and reasons only. It never contains a setting's value. */
export class EnvError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'EnvError';
  }
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  // An empty line in .env means "not set".
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const parsed = rawSchema.safeParse(present);
  if (!parsed.success) {
    throw new EnvError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }
  const raw = parsed.data;
  const isProduction = raw.NODE_ENV === 'production';

  const problems = isProduction ? findProductionProblems(raw) : [];
  if (problems.length > 0) throw new EnvError(problems);

  const generatedSecrets: SecretName[] = [];
  const secrets = Object.fromEntries(
    SECRET_NAMES.map((name) => {
      const value = raw[name];
      if (value) return [name, value];
      generatedSecrets.push(name);
      return [name, randomBytes(32).toString('base64')];
    }),
  ) as Record<SecretName, string>;

  const publicAppUrl = raw.PUBLIC_APP_URL ?? DEV_APP_URL;
  return {
    nodeEnv: raw.NODE_ENV,
    isProduction,
    port: raw.PORT,
    logLevel: raw.LOG_LEVEL ?? (raw.NODE_ENV === 'test' ? 'silent' : 'info'),
    mongodbUri: raw.MONGODB_URI ?? DEV_MONGODB_URI,
    publicAppUrl,
    clientUrl: raw.CLIENT_URL ?? publicAppUrl,
    corsOrigins: raw.CORS_ORIGINS,
    trustProxyHops: raw.TRUST_PROXY_HOPS,
    passwordMinLength: raw.PASSWORD_MIN_LENGTH,
    secrets,
    previousSecrets: Object.fromEntries(
      ROTATING_NAMES.flatMap((name) => {
        const value = raw[`${name}_PREVIOUS`];
        return value ? [[name, value]] : [];
      }),
    ),
    mobileAuthEnabled: raw.MOBILE_AUTH_ENABLED ?? !isProduction,
    breachedPasswordCheck: raw.BREACHED_PASSWORD_CHECK,
    rateLimitMultiplier: raw.RATE_LIMIT_MULTIPLIER,
    ...(raw.SMTP_HOST &&
      raw.MAIL_FROM && {
        smtp: {
          host: raw.SMTP_HOST,
          port: raw.SMTP_PORT,
          from: raw.MAIL_FROM,
          ...(raw.SMTP_USER && { user: raw.SMTP_USER }),
          ...(raw.SMTP_PASSWORD && { password: raw.SMTP_PASSWORD }),
        },
      }),
    generatedSecrets,
  };
}

function findProductionProblems(raw: z.infer<typeof rawSchema>): string[] {
  const problems: string[] = [];
  if (!raw.MONGODB_URI) problems.push('MONGODB_URI: required in production');
  if (!raw.PUBLIC_APP_URL) problems.push('PUBLIC_APP_URL: required in production');

  if (!raw.SMTP_HOST) problems.push('SMTP_HOST: required in production, so account emails arrive');
  if (!raw.MAIL_FROM) problems.push('MAIL_FROM: required in production');
  if (raw.RATE_LIMIT_MULTIPLIER > 5) {
    problems.push('RATE_LIMIT_MULTIPLIER: at most 5 in production');
  }

  for (const name of ['PUBLIC_APP_URL', 'CLIENT_URL'] as const) {
    if (raw[name] && !raw[name].startsWith('https://')) problems.push(`${name}: must use https`);
  }
  if (raw.CORS_ORIGINS.some((origin) => !origin.startsWith('https://'))) {
    problems.push('CORS_ORIGINS: every origin must use https');
  }

  const seen = new Map<string, SecretName>();
  for (const name of SECRET_NAMES) {
    const value = raw[name];
    if (!value) {
      problems.push(`${name}: required in production`);
      continue;
    }
    if (PLACEHOLDER.test(value) || new Set(value).size < 10) {
      problems.push(`${name}: looks like a placeholder, generate a random value`);
    }
    const twin = seen.get(value);
    if (twin) problems.push(`${name}: must differ from ${twin}`);
    seen.set(value, name);
  }
  if (raw.MFA_ENCRYPTION_KEY && Buffer.from(raw.MFA_ENCRYPTION_KEY, 'base64').length !== 32) {
    problems.push('MFA_ENCRYPTION_KEY: must be 32 random bytes in base64');
  }
  return problems;
}
