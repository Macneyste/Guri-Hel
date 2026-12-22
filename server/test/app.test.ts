import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { errorResponseSchema, healthResponseSchema } from '@gurihel/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from '../src/config/database.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';

const env = loadEnv({
  NODE_ENV: 'test',
  MONGODB_URI:
    process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27018/gurihel_test?replicaSet=rs0',
});
const logger = createLogger(env);
let clientDir: string;

const makeApp = (isReady = isDatabaseReady) => createApp({ env, logger, isReady, clientDir });

beforeAll(async () => {
  clientDir = await mkdtemp(join(tmpdir(), 'gurihel-client-'));
  await mkdir(join(clientDir, 'assets'));
  await writeFile(join(clientDir, 'index.html'), '<!doctype html><title>GuriHel</title>');
});
afterAll(async () => {
  await rm(clientDir, { recursive: true });
});

describe('API basics', () => {
  it.each(['/api', '/api/v1/nothing', '/api/v2/properties'])(
    'returns JSON 404 for %s',
    async (path) => {
      const res = await request(makeApp()).get(path).set('Accept', 'text/html');
      expect(res.status).toBe(404);
      const body = errorResponseSchema.parse(res.body);
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.requestId).toBe(res.headers['x-request-id']);
    },
  );

  it('rejects malformed JSON without echoing it', async () => {
    const res = await request(makeApp())
      .post('/api/v1/nothing')
      .type('json')
      .send('{"private": oops');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
    expect(res.text).not.toContain('oops');
  });

  it('rejects a body above 100 KB', async () => {
    const res = await request(makeApp())
      .post('/api/v1/nothing')
      .send({ text: 'a'.repeat(101 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('hides the details of an unexpected error', async () => {
    const app = makeApp(() => Promise.reject(new Error('mongodb://user:pw@host failed')));
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(500);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('INTERNAL');
    expect(res.text).not.toContain('mongodb');
  });

  it('sends the security headers', async () => {
    const { headers } = await request(makeApp()).get('/api/v1/health/live');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).toContain("worker-src 'self' blob:");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['permissions-policy']).toContain('geolocation=(self)');
    expect(headers['x-powered-by']).toBeUndefined();
  });
});

describe('client pages', () => {
  it('serves the client for a page address', async () => {
    const res = await request(makeApp()).get('/property/GH-000130');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>GuriHel</title>');
  });

  it('returns 404 for a missing asset instead of the client page', async () => {
    const res = await request(makeApp()).get('/assets/missing.js');
    expect(res.status).toBe(404);
  });
});

describe('health with a real MongoDB', () => {
  it('is live but not ready before the database connects, and ready after', async () => {
    const app = makeApp();
    const live = await request(app).get('/api/v1/health/live');
    expect(healthResponseSchema.parse(live.body).data.status).toBe('ok');

    expect((await request(app).get('/api/v1/health/ready')).status).toBe(503);
    await connectDatabase(env);
    try {
      const ready = await request(app).get('/api/v1/health/ready');
      expect(ready.status).toBe(200);
      expect(healthResponseSchema.parse(ready.body).data.status).toBe('ok');
    } finally {
      await disconnectDatabase();
    }
    expect((await request(app).get('/api/v1/health/ready')).status).toBe(503);
  });
});
