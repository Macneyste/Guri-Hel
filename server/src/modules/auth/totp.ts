import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { sameText } from './keys.js';

const STEP_SECONDS = 30;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function toBase32(bytes: Buffer): string {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? [])
    .map((part) => BASE32[parseInt(part.padEnd(5, '0'), 2)])
    .join('');
}

export const newTotpSecret = () => randomBytes(20);

/** RFC 6238 with SHA-1, six digits and 30 seconds, which every authenticator app supports. */
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', secret).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 0x0f;
  const number = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, '0');
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/** Accepts one step of clock difference. Returns the step, so that it can be used only once. */
export function matchTotp(secret: Buffer, code: string, now = Date.now()): number | undefined {
  const step = currentStep(now);
  return [step, step - 1, step + 1].find((candidate) =>
    sameText(totpCode(secret, candidate), code),
  );
}

export function otpauthUrl(secret: Buffer, email: string): string {
  const label = `GuriHel:${encodeURIComponent(email)}`;
  return `otpauth://totp/${label}?secret=${toBase32(secret)}&issuer=GuriHel&algorithm=SHA1&digits=6&period=30`;
}

const RECOVERY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const recoveryPart = () =>
  Array.from({ length: 5 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join('');
export const newRecoveryCodes = () =>
  Array.from({ length: 10 }, () => `${recoveryPart()}-${recoveryPart()}`);
