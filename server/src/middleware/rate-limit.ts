import { createHmac } from 'node:crypto';
import { model, mongo, Schema } from 'mongoose';
import type { Env } from '../config/env.js';
import { AppError } from './errors.js';

/** Kept in MongoDB, so limits survive a restart and count across several servers. */
const rateLimitSchema = new Schema({
  _id: { type: String, required: true },
  count: { type: Number, required: true },
  blockedUntil: { type: Date },
  resetAt: { type: Date, required: true, index: { expires: 0 } },
});
const RateLimitModel = model('RateLimit', rateLimitSchema);

const MINUTE = 60_000;
const FIRST_DELAY = 30_000;
const LONGEST_DELAY = 15 * MINUTE;

const tooMany = (until: Date) =>
  new AppError(
    'RATE_LIMITED',
    'Too many attempts. Please wait.',
    undefined,
    Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000)),
  );

/** Two first requests at the same moment can both try to insert, and one then has to repeat. */
async function retryOnce<Result>(work: () => Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === 11000) return work();
    throw error;
  }
}

export function createLimiter(env: Pick<Env, 'secrets' | 'rateLimitMultiplier'>) {
  // Emails and addresses are stored only as keyed hashes.
  const idOf = (name: string, key: string) =>
    `${name}:${createHmac('sha256', env.secrets.ANALYTICS_HASH_SECRET).update(key).digest('base64url')}`;
  const scaled = (limit: number) => Math.max(1, Math.round(limit * env.rateLimitMultiplier));

  return {
    /** Counts one use and refuses it when the window is full. */
    async consume(name: string, key: string, limit: number, windowMs: number): Promise<void> {
      const now = new Date();
      const fresh = { $lte: [{ $ifNull: ['$resetAt', now] }, now] };
      const entry = await retryOnce(() =>
        RateLimitModel.findOneAndUpdate(
          { _id: idOf(name, key) },
          [
            {
              $set: {
                count: { $cond: [fresh, 1, { $add: ['$count', 1] }] },
                resetAt: { $cond: [fresh, new Date(now.getTime() + windowMs), '$resetAt'] },
              },
            },
          ],
          { upsert: true, returnDocument: 'after', updatePipeline: true },
        ).lean(),
      );
      if (entry.count > scaled(limit)) throw tooMany(entry.resetAt);
    },

    /**
     * Counts an attempt before it is checked, so that parallel guesses cannot slip through. After
     * `free` attempts each new one must wait, and the wait doubles up to 15 minutes. It never locks
     * an account for good. Call `forgive` after a success.
     */
    async attempt(name: string, key: string, free: number): Promise<void> {
      const now = new Date();
      const allowed = scaled(free);
      const fresh = { $lte: [{ $ifNull: ['$resetAt', now] }, now] };
      const blocked = { $gt: [{ $ifNull: ['$blockedUntil', now] }, now] };
      const delay = {
        $min: [
          LONGEST_DELAY,
          {
            $multiply: [
              FIRST_DELAY,
              { $pow: [2, { $min: [10, { $subtract: ['$count', allowed] }] }] },
            ],
          },
        ],
      };
      const before = await retryOnce(() =>
        RateLimitModel.findOneAndUpdate(
          { _id: idOf(name, key) },
          [
            {
              $set: {
                count: {
                  $switch: {
                    branches: [
                      { case: blocked, then: '$count' },
                      { case: fresh, then: 1 },
                    ],
                    default: { $add: ['$count', 1] },
                  },
                },
                blockedUntil: { $cond: [blocked, '$blockedUntil', null] },
              },
            },
            {
              $set: {
                blockedUntil: {
                  $cond: [
                    { $and: [{ $eq: ['$blockedUntil', null] }, { $gte: ['$count', allowed] }] },
                    { $add: [now, delay] },
                    '$blockedUntil',
                  ],
                },
                resetAt: new Date(now.getTime() + 15 * MINUTE + LONGEST_DELAY),
              },
            },
          ],
          { upsert: true, returnDocument: 'before', updatePipeline: true },
        ).lean(),
      );
      if (before?.blockedUntil && before.blockedUntil > now) throw tooMany(before.blockedUntil);
    },

    async forgive(name: string, key: string): Promise<void> {
      await RateLimitModel.deleteOne({ _id: idOf(name, key) });
    },
  };
}
export type Limiter = ReturnType<typeof createLimiter>;
