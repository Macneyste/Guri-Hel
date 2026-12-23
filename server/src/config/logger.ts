import { pino, type DestinationStream, type Logger } from 'pino';
import type { Env } from './env.js';

const SENSITIVE_KEYS = [
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'csrfToken',
  'challengeId',
  'recoveryCodes',
  'secret',
  'cookie',
  'authorization',
  'email',
  'phone',
  'coordinates',
  'privateLocation',
  'privateAddress',
];

/** JSON output escapes control characters, so user text cannot forge a log line. */
export function createLogger(env: Pick<Env, 'logLevel'>, destination?: DestinationStream): Logger {
  const options = {
    level: env.logLevel,
    redact: {
      paths: SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
      censor: '[redacted]',
    },
  };
  return destination ? pino(options, destination) : pino(options);
}
