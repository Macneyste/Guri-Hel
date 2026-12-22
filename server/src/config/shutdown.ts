import type { Server } from 'node:http';
import type { Logger } from 'pino';

interface ShutdownOptions {
  server: Server;
  logger: Logger;
  /** Run in order once requests have finished, for example stop jobs, then close MongoDB. */
  cleanup: (() => Promise<void>)[];
  timeoutMs?: number;
}

/** Returns a function that is safe to call more than once and resolves when all is closed. */
export function createShutdown({ server, logger, cleanup, timeoutMs = 10_000 }: ShutdownOptions) {
  let running: Promise<void> | undefined;

  async function run() {
    const force = setTimeout(() => {
      logger.warn('closing connections that did not finish in time');
      server.closeAllConnections();
    }, timeoutMs);
    // close() stops new connections, drops idle ones and waits for active requests.
    await new Promise<void>((resolve) => server.close(() => resolve()));
    clearTimeout(force);
    for (const step of cleanup) await step();
    logger.info('shutdown complete');
  }

  return () => (running ??= run());
}
