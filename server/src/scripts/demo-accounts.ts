import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ROLES } from '@gurihel/shared';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadEnv } from '../config/env.js';
import { AuthTokenModel, MfaCredentialModel } from '../modules/auth/auth.models.js';
import { isStaffPassword } from '../modules/auth/auth.service.js';
import { hashPassword } from '../modules/auth/password.js';
import { endUserSessions } from '../modules/auth/session.service.js';
import { UserModel } from '../modules/users/user.model.js';
import { assertDevelopmentDatabase } from './seed-run.js';

/** Makes one account per role with new random passwords. Running it again replaces the passwords. */
const env = loadEnv(process.env);
await connectDatabase(env);
try {
  assertDevelopmentDatabase(env, mongoose.connection.db?.databaseName);
  await UserModel.init();
  const lines: string[] = [];
  for (const role of ROLES) {
    const email = `${role.replace('_', '')}@demo.gurihel.test`;
    const password = randomBytes(12).toString('base64url');
    const user = await UserModel.findOneAndUpdate(
      { email },
      {
        $set: {
          name: `Tijaabo ${role}`,
          role,
          status: 'active',
          locale: 'so',
          passwordHash: await hashPassword(password),
          staffPassword: isStaffPassword(password),
          emailVerifiedAt: new Date(),
          mfaEnabled: false,
          demo: true,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    await Promise.all([
      endUserSessions(user._id),
      MfaCredentialModel.deleteMany({ user: user._id }),
      AuthTokenModel.deleteMany({ user: user._id }),
    ]);
    lines.push(`${role.padEnd(12)} ${email.padEnd(32)} ${password}`);
  }
  const folder = fileURLToPath(new URL('../../../.local/', import.meta.url));
  await mkdir(folder, { recursive: true });
  await writeFile(`${folder}demo-accounts.txt`, `${lines.join('\n')}\n`, { mode: 0o600 });
  console.log(lines.join('\n'));
  console.log('\nAlso saved in .local/demo-accounts.txt, which Git ignores.');
} finally {
  await disconnectDatabase();
}
