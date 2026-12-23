import { adminUsersResponseSchema, auditResponseSchema, ROLES, type Role } from '@gurihel/shared';
import { Router } from 'express';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMounts } from '../src/app.js';
import { disconnectDatabase } from '../src/config/database.js';
import { listRoutes, type RouteInfo } from '../src/middleware/policy.js';
import { AuditModel } from '../src/modules/audit/audit.js';
import { MfaCredentialModel } from '../src/modules/auth/auth.models.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { addUser, Browser, Phone, startTestApp } from './helpers.js';

type Actor = Role | 'guest' | 'staff without second step';
let server: Awaited<ReturnType<typeof startTestApp>>;
let routes: RouteInfo[];
const phones = {} as Record<Actor, Phone>;
const ids = {} as Record<Role, string>;

beforeAll(async () => {
  server = await startTestApp('gurihel_access_test', { RATE_LIMIT_MULTIPLIER: '100' });
  routes = listRoutes(createMounts({ env: server.env, isReady: () => Promise.resolve(true) }));
  phones.guest = new Phone(server.app);
  for (const role of ROLES) {
    const { email, id } = await addUser(role, role);
    ids[role] = id;
    phones[role] = new Phone(server.app);
    if (role === 'admin' || role === 'super_admin') await phones[role].loginWithMfa(email);
    else await phones[role].login(email);
  }
  const fresh = await addUser('fresh', 'super_admin');
  phones['staff without second step'] = new Phone(server.app);
  await phones['staff without second step'].login(fresh.email);
});
afterAll(async () => {
  await disconnectDatabase();
});

describe('policy registry', () => {
  it('knows every route, and public ones are only these', () => {
    expect(routes.length).toBeGreaterThan(30);
    const open = routes.filter((route) => route.policy === 'public');
    expect(open.map((route) => `${route.method} ${route.path.replace('/api/v1', '')}`)).toEqual([
      'get /health/live',
      'get /health/ready',
      'get /auth/csrf',
      'post /auth/register',
      'post /auth/login',
      'post /auth/mfa',
      'post /auth/refresh',
      'post /auth/resend-verification',
      'post /auth/forgot-password',
      'post /auth/verify-email',
      'post /auth/reset-password',
      'get /cities',
      'get /cities/:slug/districts',
      'get /properties',
      'get /properties/map',
      'get /properties/:code',
    ]);
  });

  it('refuses a route without a policy and a hidden router', () => {
    const open = Router();
    open.get('/secret', (_req, res) => {
      res.json({});
    });
    expect(() => listRoutes([{ path: '/api/v1/x', router: open }])).toThrow('no access policy');
    const nested = Router();
    nested.use('/inner', open);
    expect(() => listRoutes([{ path: '/api/v1/x', router: nested }])).toThrow('at the top');
  });
});

describe('authorization matrix', () => {
  // What each actor may do. A new permission has to be added here on purpose.
  const allowed: Record<string, Actor[]> = {
    'permission users:read': ['admin', 'super_admin'],
    'permission users:suspend': ['admin', 'super_admin'],
    'permission users:set_role': ['super_admin'],
    'permission audit:read': ['admin', 'super_admin'],
    authenticated: [...ROLES, 'staff without second step'],
  };

  it('answers every private route for every actor as planned', async () => {
    const missing = 'f'.repeat(24);
    const wrong: string[] = [];
    let checks = 0;
    for (const { method, path, policy } of routes) {
      if (policy.startsWith('public')) continue;
      // These would end the test's own sessions. Their guard is the same handler as for the others.
      const skipSuccess = /logout|sessions$|mfa/.test(path) && method !== 'get';
      for (const actor of Object.keys(phones) as Actor[]) {
        const may = allowed[policy]?.includes(actor) ?? false;
        if (may && skipSuccess) continue;
        const address = path.replace('/api/v1', '').replace(':id', missing);
        const verb = method as 'get' | 'post' | 'patch' | 'delete';
        const res = await phones[actor].send(verb, address, verb === 'get' ? undefined : {});
        const code = res.body.error?.code;
        const expected =
          actor === 'guest'
            ? 'UNAUTHENTICATED'
            : actor === 'staff without second step' && !may
              ? 'MFA_SETUP_REQUIRED'
              : 'FORBIDDEN';
        const right = may
          ? !['UNAUTHENTICATED', 'FORBIDDEN', 'MFA_SETUP_REQUIRED', 'INTERNAL'].includes(code)
          : code === expected;
        if (!right) wrong.push(`${actor} ${method} ${path}: ${res.status} ${code}`);
        checks += 1;
      }
    }
    expect(wrong).toEqual([]);
    expect(checks).toBeGreaterThan(80);
  });

  it('uses the same rules for a website session', async () => {
    const browser = new Browser(server.app);
    await browser.login('customer@example.test');
    expect((await browser.send('get', '/admin/users')).body.error.code).toBe('FORBIDDEN');
    expect((await browser.send('get', '/auth/me')).status).toBe(200);
  });
});

describe('managing accounts', () => {
  const setRole = (actor: Role, id: string, role: Role) =>
    phones[actor].send('patch', `/admin/users/${id}/role`, { role });

  it('lists accounts in pages without private fields', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor ? `&cursor=${cursor}` : '';
      const res = await phones.admin.send('get', `/admin/users?limit=2${query}`);
      const page = adminUsersResponseSchema.parse(res.body);
      seen.push(...page.data.map((user) => user.id));
      cursor = page.meta.nextCursor;
    } while (cursor);
    expect(new Set(seen).size).toBe(await UserModel.countDocuments());
    expect(seen).toHaveLength(new Set(seen).size);
  });

  it('changes a role at once and ends the old sessions', async () => {
    const { email, id } = await addUser('kordhin');
    const phone = new Phone(server.app);
    await phone.login(email);
    expect((await setRole('super_admin', id, 'agent')).status).toBe(204);
    expect((await phone.send('get', '/auth/me')).status).toBe(401);
    expect((await phone.login(email)).body.data.user.role).toBe('agent');
    const entry = await AuditModel.findOne({ action: 'user.role_changed', target: id })
      .lean()
      .orFail();
    expect(entry.details).toEqual({ from: 'customer', to: 'agent' });
    expect(entry.actor?.toHexString()).toBe(ids.super_admin);
  });

  it('keeps people away from their own role and from weak staff accounts', async () => {
    expect((await setRole('super_admin', ids.super_admin, 'admin')).status).toBe(403);
    const { id } = await addUser('gaaban');
    await UserModel.updateOne({ _id: id }, { $set: { staffPassword: false } });
    expect((await setRole('super_admin', id, 'admin')).status).toBe(409);
  });

  it('suspends at once, and an admin cannot suspend staff', async () => {
    const { email, id } = await addUser('hakin');
    const phone = new Phone(server.app);
    await phone.login(email);
    expect((await phones.admin.send('post', `/admin/users/${id}/suspend`)).status).toBe(204);
    expect((await phone.send('get', '/auth/me')).status).toBe(401);
    expect((await phone.login(email)).body.error.code).toBe('ACCOUNT_SUSPENDED');
    expect((await phone.login(email, 'wrong')).body.error.code).toBe('INVALID_CREDENTIALS');
    expect((await phones.admin.send('post', `/admin/users/${id}/reactivate`)).status).toBe(204);
    expect((await phone.login(email)).status).toBe(200);

    const staff = await phones.admin.send('post', `/admin/users/${ids.super_admin}/suspend`);
    expect(staff.status).toBe(403);
  });

  it('keeps one super admin when two remove each other at the same moment', async () => {
    await UserModel.deleteOne({ email: 'fresh@example.test' });
    const { email, id } = await addUser('labaad', 'super_admin');
    const second = new Phone(server.app);
    await second.loginWithMfa(email);
    const answers = await Promise.all([
      setRole('super_admin', id, 'customer'),
      second.send('patch', `/admin/users/${ids.super_admin}/role`, { role: 'customer' }),
    ]);
    expect(answers.filter((res) => res.status === 204).length).toBeLessThanOrEqual(1);
    expect(
      await UserModel.countDocuments({ role: 'super_admin', status: 'active' }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('shows the audit log, which cannot be changed', async () => {
    const res = await phones.admin.send('get', '/admin/audit-logs?limit=50');
    const { data } = auditResponseSchema.parse(res.body);
    expect(data.length).toBeGreaterThan(10);
    expect(res.text).not.toContain('@example.test');
    await expect(AuditModel.updateMany({}, { $set: { requestId: 'x' } })).rejects.toThrow('grows');
    await expect(AuditModel.deleteMany({})).rejects.toThrow('grows');
    expect(await MfaCredentialModel.countDocuments()).toBeGreaterThan(0);
  });
});
