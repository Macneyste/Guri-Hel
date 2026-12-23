import { STAFF_PASSWORD_MIN_LENGTH, type registerSchema } from '@gurihel/shared';
import mongoose, { mongo, Types } from 'mongoose';
import type { z } from 'zod';
import type { Env } from '../../config/env.js';
import { op } from '../../config/query.js';
import { queueMail } from '../../jobs/outbox.js';
import { AppError } from '../../middleware/errors.js';
import type { Limiter } from '../../middleware/rate-limit.js';
import { audit } from '../audit/audit.js';
import { UserModel, type UserRecord } from '../users/user.model.js';
import { AuthTokenModel, SessionModel } from './auth.models.js';
import { hashToken, randomToken, type Keys } from './keys.js';
import { assertMfaCode, invalidCode } from './mfa.service.js';
import { assertGoodPassword, hashPassword, verifyPassword } from './password.js';
import {
  createSession,
  endUserSessions,
  type Auth,
  type Channel,
  type SignedIn,
} from './session.service.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MFA_ATTEMPTS = 5;

export interface Client {
  ip: string;
  requestId: string;
}
export interface Device {
  channel: Channel;
  device: string;
}

export const isStaffPassword = (password: string) =>
  Array.from(password).length >= STAFF_PASSWORD_MIN_LENGTH;

export function createAuthService(env: Env, keys: Keys, limiter: Limiter) {
  const rules = { minLength: env.passwordMinLength, breachedCheck: env.breachedPasswordCheck };

  /** Checks a password with limits per account and address, per account, and per address. */
  async function checkPassword(email: string, password: string, { ip, requestId }: Client) {
    const pair = `${email} ${ip}`;
    await limiter.consume('login-ip', ip, 300, 15 * MINUTE);
    await limiter.consume('login-account', email, 60, 15 * MINUTE);
    await limiter.attempt('login', pair, 5);
    const user = await UserModel.findOne({ email }).select('+passwordHash').lean();
    const { valid, outdated } = await verifyPassword(password, user?.passwordHash);
    if (!user || !valid) {
      await audit({ action: 'login.failed', target: user?._id, requestId });
      throw new AppError('INVALID_CREDENTIALS', 'The email or password is wrong.');
    }
    await limiter.forgive('login', pair);
    if (outdated) {
      await UserModel.updateOne(
        { _id: user._id, passwordHash: user.passwordHash },
        { $set: { passwordHash: await hashPassword(password) } },
      );
    }
    return user;
  }

  async function finishLogin(user: UserRecord, device: Device, requestId: string) {
    const signedIn = await createSession(keys, user, device);
    await audit({
      action: 'login.succeeded',
      actor: user._id,
      target: user._id,
      requestId,
      details: { channel: device.channel },
    });
    return signedIn;
  }

  /** Limits guesses per account, also across several sign-ins. */
  async function limitMfa<Result>(user: Types.ObjectId, work: () => Promise<Result>) {
    const key = user.toHexString();
    await limiter.attempt('mfa', key, 10);
    const result = await work();
    await limiter.forgive('mfa', key);
    return result;
  }

  const useMfaCode = (user: Types.ObjectId, code: string, requestId: string) =>
    limitMfa(user, async () => {
      try {
        await assertMfaCode(keys, user, code, requestId);
      } catch (error) {
        await audit({ action: 'login.mfa_failed', target: user, requestId });
        throw error;
      }
    });

  return {
    limitMfa,

    /** Does the same work and gives the same answer whether or not the account exists. */
    async register(input: z.infer<typeof registerSchema>, client: Client): Promise<void> {
      await limiter.consume('register', client.ip, 10, HOUR);
      await assertGoodPassword(input.password, input, rules);
      const passwordHash = await hashPassword(input.password);
      const { name, email, role, locale } = input;
      const _id = new Types.ObjectId();
      try {
        await mongoose.connection.transaction(async (tx) => {
          await UserModel.create(
            [
              {
                _id,
                name,
                email,
                role,
                locale,
                passwordHash,
                staffPassword: isStaffPassword(input.password),
              },
            ],
            { session: tx },
          );
          await audit(
            { action: 'account.registered', actor: _id, target: _id, requestId: client.requestId },
            tx,
          );
          await queueMail('verify_email', email, tx);
        });
      } catch (error) {
        if (!(error instanceof mongo.MongoServerError && error.code === 11000)) throw error;
        await limiter.consume('already-registered', email, 3, HOUR).then(
          () => queueMail('already_registered', email),
          () => undefined,
        );
      }
    },

    /** The worker looks the account up later, so the answer and its timing tell nothing. */
    async requestMail(
      kind: 'verify_email' | 'reset_password',
      email: string,
      client: Client,
    ): Promise<void> {
      await limiter.consume(`${kind}-ip`, client.ip, 30, HOUR);
      await limiter.consume(kind, email, 3, HOUR);
      await queueMail(kind, email);
    },

    async login(
      input: { email: string; password: string },
      device: Device,
      client: Client,
    ): Promise<SignedIn | { challengeId: string }> {
      const user = await checkPassword(input.email, input.password, client);
      if (user.status !== 'active') {
        throw new AppError('ACCOUNT_SUSPENDED', 'This account is suspended.');
      }
      if (!user.mfaEnabled) return finishLogin(user, device, client.requestId);
      const challengeId = randomToken();
      await AuthTokenModel.create({
        hash: hashToken(challengeId),
        purpose: 'mfa_login',
        user: user._id,
        ...device,
        expiresAt: new Date(Date.now() + 5 * MINUTE),
      });
      return { challengeId };
    },

    async finishMfa(challengeId: string, code: string, channel: Channel, client: Client) {
      const filter = { hash: hashToken(challengeId), purpose: 'mfa_login' as const, channel };
      const challenge = await AuthTokenModel.findOneAndUpdate(
        { ...filter, attempts: op({ $lt: MFA_ATTEMPTS }), expiresAt: op({ $gt: new Date() }) },
        { $inc: { attempts: 1 } },
      ).lean();
      if (!challenge) throw invalidCode();
      await useMfaCode(challenge.user, code, client.requestId);
      // Only one request can finish a challenge.
      if (!(await AuthTokenModel.findOneAndDelete(filter).lean())) throw invalidCode();
      const user = await UserModel.findById(challenge.user).lean();
      if (user?.status !== 'active') {
        throw new AppError('ACCOUNT_SUSPENDED', 'This account is suspended.');
      }
      return finishLogin(user, { channel, device: challenge.device ?? '' }, client.requestId);
    },

    async verifyEmail(token: string, client: Client): Promise<void> {
      await limiter.consume('link', client.ip, 60, HOUR);
      const record = await AuthTokenModel.findOneAndDelete({
        hash: hashToken(token),
        purpose: 'verify_email',
        expiresAt: op({ $gt: new Date() }),
      }).lean();
      if (!record) throw new AppError('TOKEN_INVALID', 'This link no longer works.');
      await UserModel.updateOne(
        { _id: record.user, emailVerifiedAt: op({ $exists: false }) },
        { $set: { emailVerifiedAt: new Date() } },
      );
    },

    async resetPassword(token: string, password: string, client: Client): Promise<void> {
      await limiter.consume('link', client.ip, 60, HOUR);
      const filter = { hash: hashToken(token), purpose: 'reset_password' as const };
      const invalid = () => new AppError('TOKEN_INVALID', 'This link no longer works.');
      const record = await AuthTokenModel.findOne({
        ...filter,
        expiresAt: op({ $gt: new Date() }),
      }).lean();
      const user = record && (await UserModel.findById(record.user).lean());
      if (!user) throw invalid();
      // Checked before the link is used up, so the person can try a better password.
      await assertGoodPassword(password, user, rules);
      const passwordHash = await hashPassword(password);
      await mongoose.connection.transaction(async (tx) => {
        const used = await AuthTokenModel.findOneAndDelete(filter, { session: tx }).lean();
        if (!used) throw invalid();
        await UserModel.updateOne(
          { _id: user._id },
          {
            $set: {
              passwordHash,
              staffPassword: isStaffPassword(password),
              // The link proves that the person owns the address.
              emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
            },
          },
          { session: tx },
        );
        // A sign-in that waits for its second step used the old password.
        await AuthTokenModel.deleteMany({ user: user._id }, { session: tx });
        await endUserSessions(user._id, { tx });
        await audit(
          { action: 'password.reset', target: user._id, requestId: client.requestId },
          tx,
        );
        await queueMail('password_changed', user.email, tx);
      });
    },

    async changePassword(
      { user, session }: Auth,
      input: { currentPassword: string; password: string },
      client: Client,
    ): Promise<void> {
      await checkPassword(user.email, input.currentPassword, client);
      await assertGoodPassword(input.password, user, rules);
      const passwordHash = await hashPassword(input.password);
      await mongoose.connection.transaction(async (tx) => {
        await UserModel.updateOne(
          { _id: user._id },
          { $set: { passwordHash, staffPassword: isStaffPassword(input.password) } },
          { session: tx },
        );
        await AuthTokenModel.deleteMany({ user: user._id }, { session: tx });
        await endUserSessions(user._id, { keep: session._id, tx });
        await audit(
          {
            action: 'password.changed',
            actor: user._id,
            target: user._id,
            requestId: client.requestId,
          },
          tx,
        );
        await queueMail('password_changed', user.email, tx);
      });
    },

    async reauthenticate(
      { user, session }: Auth,
      input: { password: string; code?: string | undefined },
      client: Client,
    ): Promise<void> {
      await checkPassword(user.email, input.password, client);
      if (user.mfaEnabled) await useMfaCode(user._id, input.code ?? '', client.requestId);
      await SessionModel.updateOne({ _id: session._id }, { $set: { authenticatedAt: new Date() } });
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
