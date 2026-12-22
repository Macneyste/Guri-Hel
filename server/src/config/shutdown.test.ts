import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from './logger.js';
import { createShutdown } from './shutdown.js';

describe('createShutdown', () => {
  it('finishes the active request before cleanup, and runs once', async () => {
    const order: string[] = [];
    const started = Promise.withResolvers<void>();
    const server = createServer(async (_req, res) => {
      started.resolve();
      await wait(100);
      order.push('response');
      res.end('done');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    const cleanup = vi.fn(async () => {
      order.push('cleanup');
    });
    const logger = createLogger({ logLevel: 'silent' });
    const shutdown = createShutdown({ server, logger, cleanup: [cleanup] });

    const response = fetch(`http://127.0.0.1:${port}`);
    await started.promise;
    await Promise.all([shutdown(), shutdown()]);

    expect(await (await response).text()).toBe('done');
    expect(order).toEqual(['response', 'cleanup']);
    expect(cleanup).toHaveBeenCalledOnce();
    await expect(fetch(`http://127.0.0.1:${port}`)).rejects.toThrow();
  });
});
