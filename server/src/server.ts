import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from './config/database.js';
import { EnvError, loadEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createShutdown } from './config/shutdown.js';
import { createMailer } from './integrations/mail.js';
import { startOutbox } from './jobs/outbox.js';
import { UserModel } from './modules/users/user.model.js';

async function main() {
  const env = loadEnv(process.env);
  const logger = createLogger(env);
  if (env.generatedSecrets.length > 0) {
    logger.warn(
      { settings: env.generatedSecrets },
      'secrets are missing, so temporary ones were made; run "npm run env:init" to keep sessions',
    );
  }

  try {
    await connectDatabase(env);
  } catch (error) {
    logger.fatal({ err: error }, 'cannot reach MongoDB; locally, run "npm run db:up" first');
    process.exitCode = 1;
    await disconnectDatabase();
    return;
  }

  if (env.isProduction && (await UserModel.exists({ demo: true }))) {
    logger.fatal('demo accounts exist in this database; remove them before going live');
    process.exitCode = 1;
    await disconnectDatabase();
    return;
  }

  const app = createApp({
    env,
    logger,
    isReady: isDatabaseReady,
    ...(env.isProduction && {
      clientDir: fileURLToPath(new URL('../../client/dist', import.meta.url)),
    }),
  });
  const server = app.listen(env.port, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'cannot listen');
      process.exit(1);
    }
    logger.info({ port: env.port }, 'GuriHel API is ready');
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 65_000;

  const stopOutbox = startOutbox({
    sendMail: createMailer(env, fileURLToPath(new URL('../../.local/mail', import.meta.url))),
    logger,
    appUrl: env.publicAppUrl,
  });

  const shutdown = createShutdown({ server, logger, cleanup: [stopOutbox, disconnectDatabase] });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void shutdown());
}

main().catch((error: unknown) => {
  console.error(error instanceof EnvError ? error.message : error);
  process.exitCode = 1;
});
