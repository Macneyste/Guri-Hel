import { setTimeout as wait } from 'node:timers/promises';
import mongoose from 'mongoose';
import type { Env } from './env.js';

mongoose.set('strict', true);
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

export async function connectDatabase(env: Env): Promise<void> {
  await mongoose.connect(env.mongodbUri, {
    // Production indexes are created only by the explicit sync command.
    autoIndex: !env.isProduction,
    autoCreate: !env.isProduction,
    serverSelectionTimeoutMS: 5_000,
    socketTimeoutMS: 45_000,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

/** Pings instead of trusting the cached state, so a stalled server counts as down. */
export async function isDatabaseReady(): Promise<boolean> {
  const { db } = mongoose.connection;
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected || !db) return false;
  const ping = db.command({ ping: 1 }).then(
    () => true,
    () => false,
  );
  return Promise.race([ping, wait(2_000, false, { ref: false })]);
}
