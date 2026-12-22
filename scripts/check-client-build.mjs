// Fails the build when client/dist holds a server secret, a source map or development-only code.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../client/dist', import.meta.url));
const envFile = fileURLToPath(new URL('../.env', import.meta.url));

let settings = { ...process.env };
try {
  process.loadEnvFile(envFile);
  settings = { ...process.env };
} catch {
  // A build machine may have no .env file.
}
const secretName = /(SECRET|PASSWORD|_KEY|TOKEN|MONGODB_URI|SMTP_USER)$/;
const secrets = Object.entries(settings).filter(
  ([name, value]) => secretName.test(name) && !name.startsWith('VITE_') && value.length >= 8,
);

const problems = [];
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  if (entry.name.endsWith('.map')) problems.push(`${file}: source map`);
  if (/UiKit/i.test(entry.name)) problems.push(`${file}: development-only UI kit`);
  if (!/\.(js|css|html|json|svg|webmanifest)$/.test(entry.name)) continue;
  const text = readFileSync(file, 'utf8');
  if (text.includes('sourceMappingURL=')) problems.push(`${file}: source map reference`);
  // Report the name only, never the value.
  for (const [name, value] of secrets) {
    if (text.includes(value)) problems.push(`${file}: contains the value of ${name}`);
  }
}
if (problems.length > 0) {
  console.error(`The client build is not safe to publish:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Client build checked against ${secrets.length} secrets: clean.`);
