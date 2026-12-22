import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from './logger.js';
import { createShutdown } from './shutdown.js';

describe('createShutdown', () => {
  it('finishes the active request before cleanup, and runs once', async () => {
    const order: string[] = [];
    const server = createServer((_req, res) => {
      void wait(100).then(() => {
        order.push('response');
        res.end('done');
      });
    });
    const started = once(server, 'request');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    const cleanup = vi.fn(() => {
      order.push('cleanup');
      return Promise.resolve();
    });
    const logger = createLogger({ logLevel: 'silent' });
    const shutdown = createShutdown({ server, logger, cleanup: [cleanup] });

    const response = fetch(`http://127.0.0.1:${port}`);
    await started;
    await Promise.all([shutdown(), shutdown()]);

    expect(await (await response).text()).toBe('done');
    expect(order).toEqual(['response', 'cleanup']);
    expect(cleanup).toHaveBeenCalledOnce();
    await expect(fetch(`http://127.0.0.1:${port}`)).rejects.toThrow();
  });
});
