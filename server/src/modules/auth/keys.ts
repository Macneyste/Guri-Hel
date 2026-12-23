import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { Env } from '../../config/env.js';

export interface Key {
  id: string;
  bytes: Buffer;
}
/** The first key signs. The others only verify, so a secret can be replaced without an outage. */
export type Keyring = [Key, ...Key[]];

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest();

function toKey(secret: string): Key {
  const decoded = Buffer.from(secret, 'base64');
  const bytes = decoded.length === 32 ? decoded : sha256(secret);
  return { id: sha256(bytes).toString('hex').slice(0, 8), bytes };
}

export function createKeys(env: Pick<Env, 'secrets' | 'previousSecrets'>) {
  const ring = (name: 'JWT_ACCESS_SECRET' | 'CSRF_SECRET' | 'MFA_ENCRYPTION_KEY'): Keyring => {
    const previous = env.previousSecrets[name];
    return [toKey(env.secrets[name]), ...(previous ? [toKey(previous)] : [])];
  };
  return {
    access: ring('JWT_ACCESS_SECRET'),
    csrf: ring('CSRF_SECRET'),
    mfa: ring('MFA_ENCRYPTION_KEY'),
  };
}
export type Keys = ReturnType<typeof createKeys>;

/** 256 random bits. Only the hash is stored, so a copy of the database opens no session. */
export const randomToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => sha256(token).toString('hex');

export function hmac(key: Key, value: string): string {
  return createHmac('sha256', key.bytes).update(value).digest('base64url');
}

export function sameText(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

/** AES-256-GCM. `owner` is bound to the result, so a secret cannot be moved to another account. */
export function encrypt([key]: Keyring, plain: string, owner: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key.bytes, iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [key.id, iv.toString('base64url'), cipher.getAuthTag().toString('base64url')]
    .concat(body.toString('base64url'))
    .join('.');
}

export function decrypt(ring: Keyring, sealed: string, owner: string): string {
  const [id, iv = '', tag = '', body = ''] = sealed.split('.');
  const key = ring.find((entry) => entry.id === id);
  if (!key) throw new Error('No key can open this value.');
  const decipher = createDecipheriv('aes-256-gcm', key.bytes, Buffer.from(iv, 'base64url'), {
    authTagLength: 16,
  })
    .setAAD(Buffer.from(owner))
    .setAuthTag(Buffer.from(tag, 'base64url'));
  return decipher.update(body, 'base64url', 'utf8') + decipher.final('utf8');
}
