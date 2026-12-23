import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { EnvError, loadEnv } from './env.js';

const secret = () => randomBytes(32).toString('base64');
const production = () => ({
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://db.internal/gurihel',
  PUBLIC_APP_URL: 'https://gurihel.test',
  JWT_ACCESS_SECRET: secret(),
  CSRF_SECRET: secret(),
  MFA_ENCRYPTION_KEY: secret(),
  LOCATION_PRIVACY_SECRET: secret(),
  ANALYTICS_HASH_SECRET: secret(),
  SMTP_HOST: 'smtp.gurihel.test',
  MAIL_FROM: 'GuriHel <noreply@gurihel.test>',
});

describe('loadEnv', () => {
  it('starts in development with nothing configured', () => {
    const env = loadEnv({});
    expect(env.isProduction).toBe(false);
    expect(env.port).toBe(5000);
    expect(env.generatedSecrets).toHaveLength(5);
  });

  it('treats an empty value as not set', () => {
    expect(loadEnv({ PORT: '', MONGODB_URI: '' }).port).toBe(5000);
  });

  it('accepts a complete production configuration', () => {
    const env = loadEnv(production());
    expect(env.isProduction).toBe(true);
    expect(env.mobileAuthEnabled).toBe(false);
    expect(env.generatedSecrets).toEqual([]);
  });

  it.each([
    ['a missing secret', { CSRF_SECRET: undefined }, 'CSRF_SECRET'],
    ['a short secret', { CSRF_SECRET: 'short' }, 'CSRF_SECRET'],
    ['a placeholder secret', { CSRF_SECRET: 'change-me-'.repeat(5) }, 'CSRF_SECRET'],
    ['a repeated character', { CSRF_SECRET: 'a'.repeat(44) }, 'CSRF_SECRET'],
    ['a public URL without TLS', { PUBLIC_APP_URL: 'http://gurihel.test' }, 'PUBLIC_APP_URL'],
    ['a CORS origin without TLS', { CORS_ORIGINS: 'http://gurihel.test' }, 'CORS_ORIGINS'],
    ['a wildcard CORS origin', { CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
    ['no mail server', { SMTP_HOST: undefined }, 'SMTP_HOST'],
    ['very loose rate limits', { RATE_LIMIT_MULTIPLIER: '50' }, 'RATE_LIMIT_MULTIPLIER'],
    ['no database', { MONGODB_URI: undefined }, 'MONGODB_URI'],
    ['an MFA key of the wrong size', { MFA_ENCRYPTION_KEY: 'x7'.repeat(30) }, 'MFA_ENCRYPTION_KEY'],
  ])('refuses production with %s', (_name, override, setting) => {
    expect(() => loadEnv({ ...production(), ...override })).toThrow(setting);
  });

  it('refuses production when two secrets are the same', () => {
    const same = secret();
    const source = { ...production(), JWT_ACCESS_SECRET: same, CSRF_SECRET: same };
    expect(() => loadEnv(source)).toThrow('must differ');
  });

  it('never prints a rejected value', () => {
    const value = 'change-me-very-private-value-1234567890';
    try {
      loadEnv({ ...production(), CSRF_SECRET: value });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      expect(String(error)).not.toContain(value);
    }
  });
});
