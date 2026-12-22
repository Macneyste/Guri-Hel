// Creates .env from .env.example and fills in fresh random secrets. Never overwrites a file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../.env', import.meta.url);
if (existsSync(target)) {
  console.log('.env already exists, so nothing was changed.');
  process.exit(0);
}
const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const names =
  /^(JWT_ACCESS_SECRET|CSRF_SECRET|MFA_ENCRYPTION_KEY|LOCATION_PRIVACY_SECRET|ANALYTICS_HASH_SECRET)=$/gm;
writeFileSync(
  target,
  example.replace(names, (_line, name) => `${name}=${randomBytes(32).toString('base64')}`),
  { mode: 0o600, flag: 'wx' },
);
console.log('Created .env with new random secrets. Keep it private; Git ignores it.');
