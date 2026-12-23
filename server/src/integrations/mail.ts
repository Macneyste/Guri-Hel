import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTransport } from 'nodemailer';
import type { Env } from '../config/env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type SendMail = (mail: Mail) => Promise<void>;

/** Saves the message as a file on this computer. `loadEnv` makes this impossible in production. */
function saveToFolder(folder: string): SendMail {
  return async ({ to, subject, text }) => {
    await mkdir(folder, { recursive: true });
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    await writeFile(join(folder, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`, {
      mode: 0o600,
    });
  };
}

export function createMailer(env: Env, folder: string): SendMail {
  if (!env.smtp) {
    if (env.isProduction) throw new Error('Production needs a mail server.');
    return saveToFolder(folder);
  }
  const { host, port, from, user, password } = env.smtp;
  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(user && password && { auth: { user, pass: password } }),
  });
  return async (mail) => {
    await transport.sendMail({ from, ...mail });
  };
}
