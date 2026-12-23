import {
  mobileLoginResponseSchema,
  mobileRefreshResponseSchema,
  sessionsResponseSchema,
  userResponseSchema,
  webLoginResponseSchema,
} from '@gurihel/shared';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectDatabase } from '../src/config/database.js';
import { AuditModel } from '../src/modules/audit/audit.js';
import {
  AuthTokenModel,
  MfaCredentialModel,
  RefreshTokenModel,
  SessionModel,
} from '../src/modules/auth/auth.models.js';
import { UserModel } from '../src/modules/users/user.model.js';
import {
  addUser,
  API,
  Browser,
  codeFor,
  linkToken,
  ORIGIN,
  PASSWORD,
  Phone,
  startTestApp,
} from './helpers.js';

let server: Awaited<ReturnType<typeof startTestApp>>;
let people = 0;
const person = () => addUser(`qof${(people += 1)}`);

beforeAll(async () => {
  server = await startTestApp('gurihel_auth_test');
});
beforeEach(async () => {
  await mongoose.connection.collection('ratelimits').deleteMany({});
});
afterAll(async () => {
  await disconnectDatabase();
});

const errorOf = (res: request.Response) => [res.status, String(res.body.error?.code)];

describe('registration', () => {
  const input = {
    name: 'Xaawo Cali',
    email: 'Xaawo@Example.test',
    password: 'shan geel oo cadcad',
    role: 'owner',
    locale: 'so',
  };

  it('gives one answer for new and known emails, and only the email differs', async () => {
    const phone = new Phone(server.app);
    const first = await phone.send('post', '/auth/mobile/register', input);
    const [welcome, ...none] = await server.readMail();
    const second = await phone.send('post', '/auth/mobile/register', {
      ...input,
      password: 'another long phrase 9',
    });
    const [notice] = await server.readMail();

    expect([first.status, first.body]).toEqual([202, { data: {}, meta: {} }]);
    expect([second.status, second.body]).toEqual([202, { data: {}, meta: {} }]);
    expect(none).toEqual([]);
    expect(welcome?.to).toBe('xaawo@example.test');
    expect(linkToken(notice)).toBeUndefined();
    // The first password still works and the second does not.
    expect((await phone.login(input.email, input.password)).status).toBe(200);
    expect((await new Phone(server.app).login(input.email, 'another long phrase 9')).status).toBe(
      401,
    );

    const browser = await new Browser(server.app).open();
    const token = linkToken(welcome);
    expect(await AuthTokenModel.exists({ hash: String(token) })).toBeNull();
    const me = async () => userResponseSchema.parse((await phone.send('get', '/auth/me')).body);
    expect((await me()).data).toMatchObject({ role: 'owner', emailVerified: false });
    expect((await browser.send('post', '/auth/verify-email', { token })).status).toBe(204);
    expect((await me()).data.emailVerified).toBe(true);
    const again = await browser.send('post', '/auth/verify-email', { token });
    expect(errorOf(again)).toEqual([400, 'TOKEN_INVALID']);
  });

  it.each([
    ['a staff role', { role: 'admin' }, 'VALIDATION_FAILED'],
    ['an extra field', { status: 'active' }, 'VALIDATION_FAILED'],
    ['an operator instead of an email', { email: { $gt: '' } }, 'VALIDATION_FAILED'],
    ['a common password', { password: 'password123456' }, 'WEAK_PASSWORD'],
  ])('refuses %s', async (_name, change, code) => {
    const body = { ...input, email: 'hostile@example.test', ...change };
    const res = await new Phone(server.app).send('post', '/auth/mobile/register', body);
    expect(errorOf(res)).toEqual([422, code]);
    expect(await UserModel.exists({ email: 'hostile@example.test' })).toBeNull();
  });
});

describe('sign-in on the website', () => {
  it('uses HttpOnly cookies, returns no token and signs out', async () => {
    const { email } = await person();
    const browser = new Browser(server.app);
    const res = await browser.login(email);
    webLoginResponseSchema.parse(res.body);
    const cookies = (res.headers['set-cookie'] as unknown as string[]).filter(
      (line) => !line.includes('1970'),
    );
    expect(cookies).toHaveLength(3);
    for (const line of cookies) {
      expect(line).toMatch(/HttpOnly/);
      expect(line).toMatch(/SameSite=Lax/);
    }
    for (const value of browser.cookies.values()) expect(res.text).not.toContain(value);

    expect((await browser.send('get', '/auth/me')).headers['cache-control']).toBe('no-store');
    const stolen = new Map(browser.cookies);
    expect((await browser.send('post', '/auth/logout')).status).toBe(204);
    expect(browser.cookies.size).toBe(0);
    browser.cookies = stolen;
    expect(errorOf(await browser.send('get', '/auth/me'))).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const { email } = await person();
    const wrong = await new Browser(server.app).login(email, 'not the password');
    const unknown = await new Browser(server.app).login('nobody@example.test');
    expect(errorOf(wrong)).toEqual([401, 'INVALID_CREDENTIALS']);
    expect(unknown.body.error).toEqual(wrong.body.error);
  });

  it('keeps website and app tokens apart', async () => {
    const { email } = await person();
    const browser = new Browser(server.app);
    await browser.login(email);
    const cookie = browser.cookies.get('gh_access') ?? '';
    const asBearer = await request(server.app)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${cookie}`);
    expect(asBearer.status).toBe(401);
    const refresh = browser.cookies.get('gh_refresh');
    const asApp = await new Phone(server.app).send('post', '/auth/mobile/refresh', {
      refreshToken: refresh,
    });
    expect(errorOf(asApp)).toEqual([401, 'SESSION_EXPIRED']);
  });
});

describe('CSRF', () => {
  it('needs our origin, a same-site request and a token for this session', async () => {
    const { email } = await person();
    const browser = new Browser(server.app);
    await browser.login(email);
    const other = await new Browser(server.app).open();
    const cookie = Array.from(browser.cookies, (pair) => pair.join('=')).join('; ');
    const good = {
      Cookie: cookie,
      Origin: ORIGIN,
      'Sec-Fetch-Site': 'same-origin',
      'X-CSRF-Token': browser.csrf,
    };
    const send = (headers: Record<string, string>) =>
      request(server.app).patch(`${API}/auth/me`).set(headers).send({ name: 'Magac Cusub' });

    const bad: Record<string, string>[] = [
      { ...good, Origin: 'https://evil.test' },
      { ...good, Origin: 'null' },
      { ...good, Origin: `${ORIGIN}.evil.test` },
      { ...good, 'Sec-Fetch-Site': 'cross-site' },
      { ...good, 'X-CSRF-Token': '' },
      { ...good, 'X-CSRF-Token': other.csrf },
      { ...good, 'X-CSRF-Token': `${browser.csrf}x` },
      { Cookie: cookie, 'X-CSRF-Token': browser.csrf },
    ];
    for (const headers of bad) expect(errorOf(await send(headers))).toEqual([403, 'CSRF_FAILED']);
    expect((await send(good)).status).toBe(200);
  });

  it('protects login too', async () => {
    const res = await request(server.app)
      .post(`${API}/auth/login`)
      .set('Origin', ORIGIN)
      .send({ email: 'a@example.test', password: PASSWORD });
    expect(errorOf(res)).toEqual([403, 'CSRF_FAILED']);
  });
});

describe('sign-in on the phone app', () => {
  it('returns tokens to the app and refuses browsers', async () => {
    const { email } = await person();
    const phone = new Phone(server.app);
    const res = await phone.login(email);
    mobileLoginResponseSchema.parse(res.body);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect((await phone.send('get', '/auth/me')).body.data.email).toBe(email);
    expect((await phone.send('patch', '/auth/me', { locale: 'so' })).body.data.locale).toBe('so');

    for (const header of ['Origin', 'Sec-Fetch-Site', 'Cookie']) {
      const asBrowser = await request(server.app)
        .post(`${API}/auth/mobile/login`)
        .set(header, 'x=1')
        .send({ email, password: PASSWORD });
      expect(errorOf(asBrowser)).toEqual([403, 'FORBIDDEN']);
    }
  });

  it('refuses a changed, unsigned or foreign token', async () => {
    const { email } = await person();
    const phone = new Phone(server.app);
    await phone.login(email);
    const [, payload = '', signature = ''] = phone.access.split('.');
    const none = Buffer.from('{"alg":"none","typ":"at+jwt"}').toString('base64url');
    for (const token of [`${none}.${payload}.`, `${none}.${payload}.${signature}`, 'x', '']) {
      const res = await request(server.app)
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${token}`);
      expect(errorOf(res)).toEqual([401, 'UNAUTHENTICATED']);
    }
  });
});

describe('refresh tokens', () => {
  const refresh = (refreshToken: string) =>
    new Phone(server.app).send('post', '/auth/mobile/refresh', { refreshToken });

  it('changes on every use, and one of several parallel requests gets the new one', async () => {
    const { email } = await person();
    const phone = new Phone(server.app);
    await phone.login(email);
    const answers = await Promise.all([1, 2, 3, 4].map(() => refresh(phone.refresh)));
    const tokens = answers.map((res) => mobileRefreshResponseSchema.parse(res.body).data);
    const fresh = tokens.flatMap((entry) => entry.refreshToken ?? []);
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).not.toBe(phone.refresh);
    for (const { accessToken } of tokens) {
      phone.access = accessToken;
      expect((await phone.send('get', '/auth/me')).status).toBe(200);
    }
  });

  it('ends the session when an old token comes back later', async () => {
    const { email, id } = await person();
    const phone = new Phone(server.app);
    await phone.login(email);
    const old = phone.refresh;
    phone.keep((await refresh(old)).body.data);
    await RefreshTokenModel.updateMany(
      { usedAt: mongoose.trusted({ $exists: true }) },
      { $set: { usedAt: new Date(Date.now() - 11_000) } },
    );
    expect(errorOf(await refresh(old))).toEqual([401, 'SESSION_EXPIRED']);
    expect(errorOf(await refresh(phone.refresh))).toEqual([401, 'SESSION_EXPIRED']);
    expect((await phone.send('get', '/auth/me')).status).toBe(401);
    expect(await AuditModel.exists({ action: 'session.reuse_detected', target: id })).toBeTruthy();
  });

  it('renews website cookies and clears them when the session is gone', async () => {
    const { email, id } = await person();
    const browser = new Browser(server.app);
    await browser.login(email);
    const before = browser.cookies.get('gh_refresh');
    browser.cookies.delete('gh_access');
    expect((await browser.send('post', '/auth/refresh')).status).toBe(204);
    expect(browser.cookies.get('gh_refresh')).not.toBe(before);
    expect((await browser.send('get', '/auth/me')).status).toBe(200);
    await SessionModel.deleteMany({ user: id });
    expect(errorOf(await browser.send('post', '/auth/refresh'))).toEqual([401, 'SESSION_EXPIRED']);
    expect(browser.cookies.size).toBe(0);
  });

  it('stops at the idle limit and at the final limit', async () => {
    for (const change of [
      { lastSeenAt: new Date(Date.now() - 15 * 86_400_000) },
      { expiresAt: new Date(Date.now() - 1_000) },
    ]) {
      const { email, id } = await person();
      const phone = new Phone(server.app);
      await phone.login(email);
      await SessionModel.updateOne({ user: id }, { $set: change });
      expect((await phone.send('get', '/auth/me')).status).toBe(401);
      expect((await refresh(phone.refresh)).status).toBe(401);
    }
  });

  it('gives staff a shorter session', async () => {
    const { email, id } = await addUser('shaqaale', 'admin');
    await new Phone(server.app).login(email);
    const session = await SessionModel.findOne({ user: id }).orFail();
    expect(session.idleMs).toBe(30 * 60_000);
    expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBe(12 * 3_600_000);
  });
});

describe('passwords', () => {
  it('resets once, ends every session and says so by email', async () => {
    const { email } = await person();
    const phone = new Phone(server.app);
    await phone.login(email);
    const browser = await new Browser(server.app).open();
    const known = await browser.send('post', '/auth/forgot-password', { email });
    const unknown = await browser.send('post', '/auth/forgot-password', {
      email: 'nobody@example.test',
    });
    expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);

    const mails = await server.readMail();
    expect(mails.map((mail) => mail.to)).toEqual([email]);
    expect(mails[0]?.text).toContain(`${ORIGIN}/reset-password#token=`);
    const token = linkToken(mails[0]);
    const reset = (password: string) =>
      browser.send('post', '/auth/reset-password', { token, password });
    expect(errorOf(await reset('password123456'))).toEqual([422, 'WEAK_PASSWORD']);
    const results = await Promise.all([reset('toddoba libaax'), reset('toddoba libaax')]);
    expect(results.map((res) => res.status).sort()).toEqual([204, 400]);

    expect((await phone.send('get', '/auth/me')).status).toBe(401);
    expect((await phone.login(email)).status).toBe(401);
    expect((await phone.login(email, 'toddoba libaax')).status).toBe(200);
    expect((await server.readMail()).map((mail) => mail.subject)).toEqual([
      'Your GuriHel password was changed',
    ]);
  });

  it('refuses an expired link', async () => {
    const { email } = await person();
    const browser = await new Browser(server.app).open();
    await browser.send('post', '/auth/forgot-password', { email });
    const token = linkToken((await server.readMail())[0]);
    await AuthTokenModel.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
    const res = await browser.send('post', '/auth/reset-password', {
      token,
      password: 'toddoba libaax',
    });
    expect(errorOf(res)).toEqual([400, 'TOKEN_INVALID']);
  });

  it('changes with the current password and signs out the other devices', async () => {
    const { email } = await person();
    const [here, there] = [new Phone(server.app), new Phone(server.app)];
    await here.login(email);
    await there.login(email);
    const change = (currentPassword: string) =>
      here.send('post', '/auth/change-password', { currentPassword, password: 'toddoba libaax' });
    expect(errorOf(await change('wrong'))).toEqual([401, 'INVALID_CREDENTIALS']);
    expect((await change(PASSWORD)).status).toBe(204);
    expect((await here.send('get', '/auth/me')).status).toBe(200);
    expect((await there.send('get', '/auth/me')).status).toBe(401);
  });
});

describe('session list', () => {
  it('shows and ends only my own sessions', async () => {
    const [mine, other] = [await person(), await person()];
    const [here, there, stranger] = [1, 2, 3].map(() => new Phone(server.app)) as [
      Phone,
      Phone,
      Phone,
    ];
    await here.login(mine.email);
    await there.login(mine.email);
    await stranger.login(other.email);
    const list = async (phone: Phone) =>
      sessionsResponseSchema.parse((await phone.send('get', '/auth/sessions')).body).data;
    const sessions = await list(here);
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((session) => session.current)).toHaveLength(1);

    const [foreign] = await list(stranger);
    const refused = await here.send('delete', `/auth/sessions/${foreign?.id}`);
    expect(errorOf(refused)).toEqual([404, 'NOT_FOUND']);
    expect((await stranger.send('get', '/auth/me')).status).toBe(200);

    expect((await here.send('delete', '/auth/sessions')).status).toBe(204);
    expect((await there.send('get', '/auth/me')).status).toBe(401);
    expect(await list(here)).toHaveLength(1);
  });
});

describe('second step', () => {
  it('turns on, is needed at sign-in, and accepts each code once', async () => {
    const { email, id } = await person();
    const phone = new Phone(server.app);
    const before = new Phone(server.app);
    await before.login(email);
    const { secret, recoveryCodes } = await phone.loginWithMfa(email);
    expect(recoveryCodes).toHaveLength(10);
    // A new session started here and the old one ended.
    expect((await phone.send('get', '/auth/me')).body.data.mfaEnabled).toBe(true);
    expect((await before.send('get', '/auth/me')).status).toBe(401);
    const stored = await MfaCredentialModel.findOne({ user: id })
      .select('+secret +recoveryHashes')
      .orFail();
    expect(JSON.stringify(stored)).not.toContain(secret);
    expect(JSON.stringify(stored)).not.toContain(recoveryCodes[0]);

    const start = async () => {
      const res = await new Phone(server.app).login(email);
      expect(res.body.data).toEqual({
        mfaRequired: true,
        challengeId: String(res.body.data.challengeId),
      });
      return String(res.body.data.challengeId);
    };
    const finish = (challengeId: string, code: string | undefined) =>
      new Phone(server.app).send('post', '/auth/mobile/mfa', { challengeId, code });

    // The code from the setup cannot be used again.
    const challenge = await start();
    expect(errorOf(await finish(challenge, codeFor(secret)))).toEqual([401, 'MFA_CODE_INVALID']);
    expect((await finish(challenge, codeFor(secret, 1))).status).toBe(200);
    expect((await finish(challenge, recoveryCodes[0])).status).toBe(401);
    expect((await finish(await start(), recoveryCodes[0])).status).toBe(200);
    expect((await finish(await start(), recoveryCodes[0])).status).toBe(401);
  });

  it('allows five tries per sign-in', async () => {
    const { email } = await person();
    const { recoveryCodes } = await new Phone(server.app).loginWithMfa(email);
    const waiting = await new Phone(server.app).login(email);
    const challengeId = String(waiting.body.data.challengeId);
    const guess = (code: string | undefined) =>
      new Phone(server.app).send('post', '/auth/mobile/mfa', { challengeId, code });
    for (let i = 0; i < 5; i += 1) expect((await guess('000000')).status).toBe(401);
    expect(errorOf(await guess(recoveryCodes[0]))).toEqual([401, 'MFA_CODE_INVALID']);
  });

  it('works on the website without showing the challenge', async () => {
    const { email } = await person();
    const { recoveryCodes } = await new Phone(server.app).loginWithMfa(email);
    const browser = new Browser(server.app);
    const res = await browser.login(email);
    expect(res.body.data).toEqual({ mfaRequired: true });
    expect((await browser.send('get', '/auth/me')).status).toBe(401);
    expect((await browser.send('post', '/auth/mfa', { code: recoveryCodes[0] })).status).toBe(200);
    expect((await browser.send('get', '/auth/me')).status).toBe(200);
  });

  it('asks for the password again after ten minutes', async () => {
    const { email, id } = await person();
    const phone = new Phone(server.app);
    const { recoveryCodes } = await phone.loginWithMfa(email);
    const old = { $set: { authenticatedAt: new Date(Date.now() - 601_000) } };
    await SessionModel.updateMany({ user: id }, old);
    const disable = () => phone.send('post', '/auth/mfa/disable');
    expect(errorOf(await disable())).toEqual([403, 'REAUTH_REQUIRED']);
    const again = (code?: string) =>
      phone.send('post', '/auth/reauthenticate', { password: PASSWORD, ...(code && { code }) });
    expect(errorOf(await again())).toEqual([401, 'MFA_CODE_INVALID']);
    expect((await again(recoveryCodes[1])).status).toBe(204);
    expect((await disable()).status).toBe(204);
    expect((await new Phone(server.app).login(email)).body.data.user.mfaEnabled).toBe(false);
  });
});

describe('limits', () => {
  it('makes a guesser wait, also with parallel guesses, but never the owner elsewhere', async () => {
    const { email } = await person();
    const guesses = await Promise.all(
      Array.from({ length: 8 }, () => new Phone(server.app).login(email, 'wrong')),
    );
    const codes = guesses.map((res) => res.status).sort();
    expect(codes).toEqual([401, 401, 401, 401, 401, 429, 429, 429]);
    const waiting = await new Phone(server.app).login(email);
    expect(errorOf(waiting)).toEqual([429, 'RATE_LIMITED']);
    const seconds = Number(waiting.headers['retry-after']);
    expect(seconds).toBeGreaterThan(20);
    expect(seconds).toBeLessThanOrEqual(30);

    const keys = await mongoose.connection.collection('ratelimits').find().toArray();
    expect(JSON.stringify(keys)).not.toContain(email);

    // The wait ends, one more wrong guess starts a longer one.
    const end = { $set: { blockedUntil: new Date(Date.now() - 1) } };
    await mongoose.connection.collection('ratelimits').updateMany({}, end);
    expect((await new Phone(server.app).login(email, 'wrong')).status).toBe(401);
    const longer = await new Phone(server.app).login(email);
    expect(Number(longer.headers['retry-after'])).toBeGreaterThan(50);
  });

  it('starts counting again after a success', async () => {
    const { email } = await person();
    for (let round = 0; round < 2; round += 1) {
      for (let i = 0; i < 4; i += 1) await new Phone(server.app).login(email, 'wrong');
      expect((await new Phone(server.app).login(email)).status).toBe(200);
    }
  });

  it('sends at most three reset emails per hour, known account or not', async () => {
    const { email } = await person();
    for (const address of [email, 'nobody@example.test']) {
      const codes: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        const phone = new Phone(server.app);
        codes.push(
          (await phone.send('post', '/auth/mobile/forgot-password', { email: address })).status,
        );
      }
      expect(codes).toEqual([202, 202, 202, 429]);
    }
  });
});
