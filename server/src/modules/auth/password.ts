import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { STAFF_PASSWORD_MIN_LENGTH, isStaff, type Role } from '@gurihel/shared';
import { AppError } from '../../middleware/errors.js';
import { COMMON_WORDS } from './common-passwords.js';

const PARAMETERS = { memory: 32 * 1024, passes: 2, parallelism: 1 };
const TAG_LENGTH = 32;
const MAX_RUNNING = 4;
const MAX_WAITING = 40;

// Each hash needs 32 MiB, so only a few run at once and the queue has an end.
let running = 0;
const waiting: (() => void)[] = [];

async function limited<Result>(work: () => Promise<Result>): Promise<Result> {
  if (running >= MAX_RUNNING) {
    if (waiting.length >= MAX_WAITING) {
      throw new AppError('PROVIDER_UNAVAILABLE', 'The service is busy. Please try again.');
    }
    // The place is handed over by the work that ends, so the count does not change here.
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else {
    running += 1;
  }
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

interface Parameters {
  memory: number;
  passes: number;
  parallelism: number;
}

const derive = (password: string, salt: Buffer, parameters: Parameters) =>
  limited(
    () =>
      new Promise<Buffer>((resolve, reject) => {
        argon2(
          'argon2id',
          {
            message: password.normalize('NFKC'),
            nonce: salt,
            tagLength: TAG_LENGTH,
            ...parameters,
          },
          (error, key) => {
            if (error) reject(error);
            else resolve(key);
          },
        );
      }),
  );

const encode = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const { memory, passes, parallelism } = PARAMETERS;
  const key = await derive(password, salt, PARAMETERS);
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(key)}`;
}

const FORMAT = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/;

// Unknown accounts are checked against this, so they take as long as real ones.
const dummyHash = hashPassword(randomBytes(16).toString('hex'));

export async function verifyPassword(
  password: string,
  stored: string | undefined,
): Promise<{ valid: boolean; outdated: boolean }> {
  const [, memory, passes, parallelism, salt = '', key = ''] =
    FORMAT.exec(stored ?? (await dummyHash)) ?? [];
  const used = {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  };
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), used);
  const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
  return {
    valid: valid && stored !== undefined,
    outdated: used.memory !== PARAMETERS.memory || used.passes !== PARAMETERS.passes,
  };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[$5]/g, 's');

/** What is left after removing common words, runs such as "1234" and repeated letters. */
function strongPart(password: string, personal: string[]): string {
  const runs = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  let rest = password.toLowerCase();
  for (const run of runs) {
    for (const line of [run, Array.from(run).reverse().join('')]) {
      for (let size = line.length; size >= 4; size -= 1) {
        for (let start = 0; start + size <= line.length; start += 1) {
          rest = rest.replaceAll(line.slice(start, start + size), ' ');
        }
      }
    }
  }
  rest = plain(rest);
  for (const word of [...personal, ...COMMON_WORDS]) rest = rest.replaceAll(plain(word), ' ');
  // "abab" and "aaaa" count once.
  return rest.replace(/(.{1,8}?)\1+/g, '$1').replace(/\s/g, '');
}

/** Sends only the first five characters of a SHA-1 hash. If the service fails, the list decides. */
async function isBreached(password: string): Promise<boolean> {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      redirect: 'error',
      signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) return false;
    const line = (await response.text())
      .split('\n')
      .find((entry) => entry.startsWith(hash.slice(5)));
    return Number(line?.split(':')[1] ?? 0) > 0;
  } catch {
    return false;
  }
}

export interface PasswordRules {
  minLength: number;
  breachedCheck: boolean;
}

export async function assertGoodPassword(
  password: string,
  person: { name: string; email: string; role: Role },
  rules: PasswordRules,
): Promise<void> {
  const minLength = isStaff(person.role)
    ? Math.max(STAFF_PASSWORD_MIN_LENGTH, rules.minLength)
    : rules.minLength;
  const personal = [...person.name.split(/\s+/), ...person.email.split(/[@.+_-]/)].filter(
    (part) => part.length >= 4,
  );
  const weak =
    Array.from(password).length < minLength ||
    strongPart(password, personal).length < 6 ||
    (rules.breachedCheck && (await isBreached(password)));
  if (weak) {
    throw new AppError('WEAK_PASSWORD', 'This password is easy to guess.', {
      password: [`Use at least ${minLength} characters that are hard to guess.`],
    });
  }
}
