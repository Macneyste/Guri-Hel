import { model, Schema, type ClientSession } from 'mongoose';
import type { Logger } from 'pino';
import { op } from '../config/query.js';
import type { SendMail } from '../integrations/mail.js';
import { AuthTokenModel } from '../modules/auth/auth.models.js';
import { hashToken, randomToken } from '../modules/auth/keys.js';
import { UserModel, type UserRecord } from '../modules/users/user.model.js';

const KINDS = [
  'verify_email',
  'already_registered',
  'reset_password',
  'password_changed',
  'mfa_changed',
] as const;
export type MailKind = (typeof KINDS)[number];

const HOUR = 3_600_000;
const MAX_ATTEMPTS = 6;

/**
 * Holds only the kind and the address. The secret link is made at the moment of sending, so it is
 * never stored. A request writes the same record whether or not the account exists.
 */
const outboxSchema = new Schema({
  kind: { type: String, enum: KINDS, required: true },
  email: { type: String, required: true },
  attempts: { type: Number, required: true, default: 0 },
  nextAt: { type: Date, required: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
const OutboxModel = model('OutboxMessage', outboxSchema);

export async function queueMail(
  kind: MailKind,
  email: string,
  session?: ClientSession,
): Promise<void> {
  const now = Date.now();
  await OutboxModel.create(
    [{ kind, email, nextAt: new Date(now), expiresAt: new Date(now + 24 * HOUR) }],
    session ? { session } : {},
  );
}

async function createLink(
  user: UserRecord,
  purpose: 'verify_email' | 'reset_password',
  appUrl: string,
): Promise<string> {
  const token = randomToken();
  // Only the newest link works.
  await AuthTokenModel.deleteMany({ user: user._id, purpose });
  await AuthTokenModel.create({
    hash: hashToken(token),
    purpose,
    user: user._id,
    expiresAt: new Date(Date.now() + (purpose === 'verify_email' ? 24 : 0.5) * HOUR),
  });
  const page = purpose === 'verify_email' ? 'verify-email' : 'reset-password';
  // The part after # never reaches a server log.
  return new URL(`/${page}#token=${token}`, appUrl).href;
}

async function write(
  kind: MailKind,
  user: UserRecord,
  appUrl: string,
): Promise<{ subject: string; text: string } | undefined> {
  const so = user.locale === 'so';
  switch (kind) {
    case 'verify_email': {
      if (user.emailVerifiedAt) return undefined;
      const link = await createLink(user, 'verify_email', appUrl);
      return so
        ? {
            subject: 'Xaqiiji email-kaaga GuriHel',
            text: `Ku soo dhowow GuriHel.\n\nSi aad email-kaaga u xaqiijiso, fur link-gan 24 saac gudahood:\n${link}\n\nHaddii aadan adigu isdiiwaangelin, iska dhaaf fariintan.`,
          }
        : {
            subject: 'Confirm your GuriHel email',
            text: `Welcome to GuriHel.\n\nOpen this link within 24 hours to confirm your email:\n${link}\n\nIf you did not register, ignore this message.`,
          };
    }
    case 'reset_password': {
      const link = await createLink(user, 'reset_password', appUrl);
      return so
        ? {
            subject: 'Beddel password-kaaga GuriHel',
            text: `Si aad password cusub u samaysato, fur link-gan 30 daqiiqo gudahood:\n${link}\n\nHaddii aadan adigu codsan, iska dhaaf fariintan. Password-kaagu isma beddelin.`,
          }
        : {
            subject: 'Reset your GuriHel password',
            text: `Open this link within 30 minutes to choose a new password:\n${link}\n\nIf you did not ask for this, ignore this message. Your password has not changed.`,
          };
    }
    case 'already_registered':
      return so
        ? {
            subject: 'Akoon GuriHel ah ayaad leedahay',
            text: `Qof ayaa isku dayay inuu email-kan ku sameeyo akoon cusub, laakiin mid ayaad hore u leedahay.\n\nHaddii uu adiga ahaa, halkan ka gal ama ka beddel password-ka:\n${appUrl}\n\nHaddii kale waxba ha samayn.`,
          }
        : {
            subject: 'You already have a GuriHel account',
            text: `Someone tried to register with this email, but you already have an account.\n\nIf it was you, sign in or reset your password here:\n${appUrl}\n\nOtherwise you do not need to do anything.`,
          };
    case 'password_changed':
      return so
        ? {
            subject: 'Password-kaaga GuriHel waa la beddelay',
            text: `Password-ka akoonkaaga waa la beddelay, qalabkii kalena waa laga saaray.\n\nHaddii aadan adigu samayn, isla markiiba beddel password-ka:\n${appUrl}`,
          }
        : {
            subject: 'Your GuriHel password was changed',
            text: `The password of your account was changed and other devices were signed out.\n\nIf this was not you, reset your password now:\n${appUrl}`,
          };
    case 'mfa_changed':
      return so
        ? {
            subject: 'Amniga akoonkaaga GuriHel waa la beddelay',
            text: `Tallaabada labaad ee gelitaanka waa la ${user.mfaEnabled ? 'shiday' : 'damiyay'}.\n\nHaddii aadan adigu samayn, isla markiiba beddel password-ka:\n${appUrl}`,
          }
        : {
            subject: 'Your GuriHel security settings changed',
            text: `The second sign-in step was turned ${user.mfaEnabled ? 'on' : 'off'}.\n\nIf this was not you, reset your password now:\n${appUrl}`,
          };
  }
}

interface OutboxOptions {
  sendMail: SendMail;
  logger: Logger;
  appUrl: string;
}

/** Sends everything that is due. Each message is claimed first, so two servers never both send it. */
export async function deliverOutbox({ sendMail, logger, appUrl }: OutboxOptions): Promise<number> {
  let sent = 0;
  for (;;) {
    const now = Date.now();
    const message = await OutboxModel.findOneAndUpdate(
      { nextAt: op({ $lte: new Date(now) }), attempts: op({ $lt: MAX_ATTEMPTS }) },
      { $inc: { attempts: 1 }, $set: { nextAt: new Date(now + 120_000) } },
      { sort: { nextAt: 1 }, returnDocument: 'after' },
    ).lean();
    if (!message) return sent;
    try {
      const user = await UserModel.findOne({ email: message.email }).lean();
      const content = user && (await write(message.kind, user, appUrl));
      if (content) {
        await sendMail({ to: message.email, ...content });
        sent += 1;
      }
      await OutboxModel.deleteOne({ _id: message._id });
    } catch (error) {
      const wait = 30_000 * 2 ** message.attempts;
      await OutboxModel.updateOne(
        { _id: message._id },
        { $set: { nextAt: new Date(Date.now() + wait) } },
      );
      // A mail server can repeat the address in its answer, so only the kind of error is logged.
      logger.error(
        { kind: message.kind, reason: error instanceof Error ? error.name : 'unknown' },
        'an email could not be sent and will be tried again',
      );
    }
  }
}

/** Checks every two seconds. Returns a function that stops it and waits for the last round. */
export function startOutbox(options: OutboxOptions): () => Promise<void> {
  let round: Promise<unknown> = Promise.resolve();
  let busy = false;
  const timer = setInterval(() => {
    if (busy) return;
    busy = true;
    round = deliverOutbox(options)
      .catch((error: unknown) => options.logger.error({ err: error }, 'the outbox failed'))
      .finally(() => (busy = false));
  }, 2_000);
  return async () => {
    clearInterval(timer);
    await round;
  };
}
