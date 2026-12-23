import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';
import { createKeys, decrypt, encrypt } from './keys.js';
import { assertGoodPassword, hashPassword, verifyPassword } from './password.js';
import { currentStep, matchTotp, toBase32, totpCode } from './totp.js';

describe('one-time codes', () => {
  const secret = Buffer.from('12345678901234567890');

  it.each([
    [59, '287082'],
    [1_111_111_109, '081804'],
    [1_234_567_890, '005924'],
    [20_000_000_000, '353130'],
  ])('matches the RFC 6238 example at second %i', (second, code) => {
    expect(totpCode(secret, currentStep(second * 1000))).toBe(code);
  });

  it('accepts a clock that is one step off, and no more', () => {
    const now = 1_700_000_000_000;
    const step = currentStep(now);
    expect(matchTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
    expect(matchTotp(secret, totpCode(secret, step + 1), now)).toBe(step + 1);
    expect(matchTotp(secret, totpCode(secret, step - 2), now)).toBeUndefined();
  });

  it('writes the secret in base32', () => {
    expect(toBase32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });
});

describe('encryption', () => {
  const secret = () => randomBytes(32).toString('base64');

  it('opens only for the same account and an unchanged value', () => {
    const { mfa } = createKeys(loadEnv({}));
    const sealed = encrypt(mfa, 'private', 'user-1');
    expect(sealed).not.toContain('private');
    expect(encrypt(mfa, 'private', 'user-1')).not.toBe(sealed);
    expect(decrypt(mfa, sealed, 'user-1')).toBe('private');
    expect(() => decrypt(mfa, sealed, 'user-2')).toThrow();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('changed').toString('base64url');
    expect(() => decrypt(mfa, parts.join('.'), 'user-1')).toThrow();
  });

  it('still opens values from the previous key after a change', () => {
    const [old, next] = [secret(), secret()];
    const sealed = encrypt(createKeys(loadEnv({ MFA_ENCRYPTION_KEY: old })).mfa, 'private', 'u');
    const both = loadEnv({ MFA_ENCRYPTION_KEY: next, MFA_ENCRYPTION_KEY_PREVIOUS: old });
    expect(decrypt(createKeys(both).mfa, sealed, 'u')).toBe('private');
    const onlyNew = createKeys(loadEnv({ MFA_ENCRYPTION_KEY: next })).mfa;
    expect(() => decrypt(onlyNew, sealed, 'u')).toThrow('No key');
  });
});

describe('passwords', () => {
  const person = { name: 'Cabdi Warsame', email: 'warsame.cali@example.test', role: 'customer' };
  const check = (password: string, role = person.role) =>
    assertGoodPassword(
      password,
      { ...person, role: role as 'customer' },
      { minLength: 12, breachedCheck: false },
    );

  it('stores Argon2id with a new salt and checks it', async () => {
    const [one, two] = await Promise.all([
      hashPassword('geel cad 77'),
      hashPassword('geel cad 77'),
    ]);
    expect(one).toMatch(/^\$argon2id\$v=19\$m=32768,t=2,p=1\$/);
    expect(one).not.toBe(two);
    expect(await verifyPassword('geel cad 77', one)).toEqual({ valid: true, outdated: false });
    expect((await verifyPassword('geel cad 78', one)).valid).toBe(false);
    expect((await verifyPassword('geel cad 77', undefined)).valid).toBe(false);
  });

  it.each([
    'short-one1',
    'password1234',
    'P@ssw0rd!2345',
    '123456789012',
    'aaaaaaaaaaaaaaaa',
    'abababababababab',
    'qwertyuiop1234',
    'warsame123456',
    'gurihel-somalia',
    'muqdisho12345',
  ])('refuses %s', async (password) => {
    await expect(check(password)).rejects.toMatchObject({ code: 'WEAK_PASSWORD' });
  });

  it.each(['geel cas iyo webi', 'Tk7-vw9Qmz2x', 'كلمة سر طويلة جدا'])(
    'accepts %s',
    async (password) => {
      await expect(check(password)).resolves.toBeUndefined();
    },
  );

  it('asks staff for 15 characters', async () => {
    await expect(check('Tk7-vw9Qmz2x', 'admin')).rejects.toMatchObject({ code: 'WEAK_PASSWORD' });
    await expect(check('Tk7-vw9Qmz2x-Hd', 'admin')).resolves.toBeUndefined();
  });
});
