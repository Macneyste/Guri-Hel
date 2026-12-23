import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { registerSchema } from '@gurihel/shared';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadEnv } from '../config/env.js';
import { audit } from '../modules/audit/audit.js';
import { isStaffPassword } from '../modules/auth/auth.service.js';
import { assertGoodPassword, hashPassword } from '../modules/auth/password.js';
import { UserModel } from '../modules/users/user.model.js';

/** Asks for the first super admin. The password is not shown and never enters the shell history. */
let hidden = false;
const output = new Writable({
  write(chunk: Buffer, _encoding, done) {
    if (!hidden) stdout.write(chunk);
    done();
  },
});
const terminal = createInterface({ input: stdin, output, terminal: true });
async function askHidden(question: string) {
  stdout.write(question);
  hidden = true;
  const value = await terminal.question('');
  hidden = false;
  stdout.write('\n');
  return value;
}

const env = loadEnv(process.env);
await connectDatabase(env);
try {
  const name = await terminal.question('Name: ');
  const email = await terminal.question('Email: ');
  const password = await askHidden('Password (at least 15 characters): ');
  if ((await askHidden('Password again: ')) !== password) {
    throw new Error('The passwords differ.');
  }
  const input = registerSchema.parse({ name, email, password });
  const person = { ...input, role: 'super_admin' as const };
  await assertGoodPassword(password, person, {
    minLength: env.passwordMinLength,
    breachedCheck: env.breachedPasswordCheck,
  });
  const passwordHash = await hashPassword(password);
  const _id = new mongoose.Types.ObjectId();
  await mongoose.connection.transaction(async (tx) => {
    await UserModel.create(
      [
        {
          _id,
          name: input.name,
          email: input.email,
          role: person.role,
          locale: input.locale,
          passwordHash,
          staffPassword: isStaffPassword(password),
          emailVerifiedAt: new Date(),
        },
      ],
      { session: tx },
    );
    await audit({ action: 'admin.created', target: _id, requestId: 'admin:create' }, tx);
  });
  console.log('The super admin is ready. Sign in and set up the second step.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'It did not work.');
  process.exitCode = 1;
} finally {
  terminal.close();
  await disconnectDatabase();
}
