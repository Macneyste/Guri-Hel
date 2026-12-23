import type { Role } from '@gurihel/shared';
import mongoose from 'mongoose';
import request, { type Response } from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import type { Mail } from '../src/integrations/mail.js';
import { deliverOutbox } from '../src/jobs/outbox.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { currentStep, totpCode } from '../src/modules/auth/totp.js';
import { UserModel } from '../src/modules/users/user.model.js';

export const PASSWORD = 'geel cas iyo webi dheer';
export const ORIGIN = 'http://localhost:5173';
export const API = '/api/v1';

const passwordHash = hashPassword(PASSWORD);

export async function startTestApp(database: string, settings: Record<string, string> = {}) {
  const base = process.env.MONGODB_TEST_SERVER ?? 'mongodb://127.0.0.1:27018';
  const env = loadEnv({
    NODE_ENV: 'test',
    MONGODB_URI: `${base}/${database}?replicaSet=rs0`,
    ...settings,
  });
  const logger = createLogger(env);
  await connectDatabase(env);
  // Emptying the collections keeps the indexes, which take long to build.
  await Promise.all(Object.values(mongoose.models).map((entry) => entry.init()));
  await Promise.all(
    Object.values(mongoose.connection.collections).map((entry) => entry.deleteMany({})),
  );
  const app = createApp({ env, logger, isReady: () => Promise.resolve(true) });
  return {
    app,
    env,
    async readMail(): Promise<Mail[]> {
      const mails: Mail[] = [];
      const sendMail = (mail: Mail) => {
        mails.push(mail);
        return Promise.resolve();
      };
      await deliverOutbox({ sendMail, logger, appUrl: env.publicAppUrl });
      return mails;
    },
  };
}
export type TestApp = Awaited<ReturnType<typeof startTestApp>>['app'];

export async function addUser(name: string, role: Role = 'customer') {
  const email = `${name}@example.test`;
  const user = await UserModel.create({
    email,
    name,
    role,
    locale: 'en',
    passwordHash: await passwordHash,
    staffPassword: true,
    emailVerifiedAt: new Date(),
  });
  return { email, id: user._id.toHexString() };
}

export const linkToken = (mail: Mail | undefined) =>
  /#token=([\w-]{43})/.exec(mail?.text ?? '')?.[1];

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function codeFor(secret: string, stepsAhead = 0): string {
  const bits = Array.from(secret, (c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((part) => parseInt(part, 2)));
  return totpCode(bytes, currentStep() + stepsAhead);
}

/** Behaves like a browser tab: keeps cookies and sends the origin and the CSRF token. */
export class Browser {
  cookies = new Map<string, string>();
  csrf = '';
  constructor(readonly app: TestApp) {}

  async send(method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) {
    const call = request(this.app)[method](`${API}${path}`);
    if (this.cookies.size > 0) {
      call.set(
        'Cookie',
        Array.from(this.cookies, ([name, value]) => `${name}=${value}`).join('; '),
      );
    }
    if (method !== 'get') {
      call.set({ Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin', 'X-CSRF-Token': this.csrf });
    }
    const res = await (body ? call.send(body) : call);
    this.keep(res);
    return res;
  }

  keep(res: Response) {
    const lines = (res.headers['set-cookie'] ?? []) as unknown as string[];
    for (const line of lines) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
  }

  async open() {
    const res = await this.send('get', '/auth/csrf');
    this.csrf = String(res.body.data.csrfToken);
    return this;
  }

  async login(email: string, password = PASSWORD) {
    await this.open();
    const res = await this.send('post', '/auth/login', { email, password });
    if (res.status === 200) await this.open();
    return res;
  }
}

/** Behaves like the phone app: bearer tokens and no browser headers. */
export class Phone {
  access = '';
  refresh = '';
  constructor(readonly app: TestApp) {}

  async send(method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) {
    const call = request(this.app)[method](`${API}${path}`);
    if (this.access) call.set('Authorization', `Bearer ${this.access}`);
    return body ? call.send(body) : call;
  }

  keep(tokens: { accessToken?: string; refreshToken?: string | null }) {
    if (tokens.accessToken) this.access = tokens.accessToken;
    if (tokens.refreshToken) this.refresh = tokens.refreshToken;
  }

  async login(email: string, password = PASSWORD) {
    const res = await this.send('post', '/auth/mobile/login', { email, password });
    if (res.status === 200) this.keep(res.body.data);
    return res;
  }

  /** Signs in and turns on the second step, as staff must. */
  async loginWithMfa(email: string) {
    await this.login(email);
    const setup = await this.send('post', '/auth/mfa/setup');
    const secret = String(setup.body.data.secret);
    const res = await this.send('post', '/auth/mfa/enable', { code: codeFor(secret) });
    this.keep(res.body.data.tokens);
    return { secret, recoveryCodes: res.body.data.recoveryCodes as string[] };
  }
}
