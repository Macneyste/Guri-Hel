import { isStaff } from '@gurihel/shared';
import { jwtVerify, SignJWT } from 'jose';
import { Types, type ClientSession } from 'mongoose';
import { op } from '../../config/query.js';
import { AppError } from '../../middleware/errors.js';
import { audit } from '../audit/audit.js';
import { UserModel, type UserRecord } from '../users/user.model.js';
import { RefreshTokenModel, SessionModel, type SessionRecord } from './auth.models.js';
import { hashToken, randomToken, type Keys } from './keys.js';

const MINUTE = 60_000;
const DAY = 86_400_000;
const ACCESS_MS = 10 * MINUTE;
/** Two tabs, or a repeated request on a weak network, can send the same refresh token twice. */
const GRACE_MS = 10_000;
const ISSUER = 'gurihel';
const AUDIENCE = 'gurihel-api';
const TOKEN_TYPE = 'at+jwt';

export type Channel = SessionRecord['channel'];
export interface Access {
  accessToken: string;
  accessExpiresAt: Date;
}
export interface SignedIn extends Access {
  refreshToken: string;
  user: UserRecord;
  session: SessionRecord;
}
export interface Auth {
  user: UserRecord;
  session: SessionRecord;
}

const unauthenticated = () => new AppError('UNAUTHENTICATED', 'Please sign in.');
const sessionExpired = () => new AppError('SESSION_EXPIRED', 'Please sign in again.');
const suspended = () => new AppError('ACCOUNT_SUSPENDED', 'This account is suspended.');

async function createAccess(keys: Keys, user: Types.ObjectId, session: Types.ObjectId) {
  const [key] = keys.access;
  const accessExpiresAt = new Date(Math.floor((Date.now() + ACCESS_MS) / 1000) * 1000);
  const accessToken = await new SignJWT({ sid: session.toHexString() })
    .setProtectedHeader({ alg: 'HS256', typ: TOKEN_TYPE, kid: key.id })
    .setSubject(user.toHexString())
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime(accessExpiresAt)
    .sign(key.bytes);
  return { accessToken, accessExpiresAt };
}

async function readAccess(keys: Keys, token: string) {
  try {
    const { payload } = await jwtVerify(
      token,
      ({ kid }) => {
        const key = keys.access.find((entry) => entry.id === kid);
        if (!key) throw new Error('unknown key');
        return key.bytes;
      },
      {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
        typ: TOKEN_TYPE,
        requiredClaims: ['exp', 'sub', 'sid'],
      },
    );
    return { user: String(payload.sub), session: String(payload.sid) };
  } catch {
    throw unauthenticated();
  }
}

const isLive = (session: SessionRecord, now = Date.now()) =>
  session.expiresAt.getTime() > now && session.lastSeenAt.getTime() + session.idleMs > now;

async function touch(session: SessionRecord): Promise<void> {
  // Once a minute is precise enough for the idle limit and saves a write on every request.
  if (Date.now() - session.lastSeenAt.getTime() < MINUTE) return;
  await SessionModel.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date() } });
}

export async function createSession(
  keys: Keys,
  user: UserRecord,
  { channel, device }: { channel: Channel; device: string },
): Promise<SignedIn> {
  const now = new Date();
  const staff = isStaff(user.role);
  const expiresAt = new Date(now.getTime() + (staff ? DAY / 2 : 30 * DAY));
  const session: SessionRecord = {
    _id: new Types.ObjectId(),
    user: user._id,
    channel,
    device,
    createdAt: now,
    lastSeenAt: now,
    authenticatedAt: now,
    idleMs: staff ? 30 * MINUTE : 14 * DAY,
    expiresAt,
  };
  const refreshToken = randomToken();
  await SessionModel.create(session);
  await RefreshTokenModel.create({
    hash: hashToken(refreshToken),
    session: session._id,
    expiresAt,
  });
  return { ...(await createAccess(keys, user._id, session._id)), refreshToken, user, session };
}

/** Reads the session and the account again on every request, so a change counts at once. */
export async function authenticate(keys: Keys, token: string, channel: Channel): Promise<Auth> {
  const claims = await readAccess(keys, token);
  const session = await SessionModel.findOne({
    _id: claims.session,
    user: claims.user,
    channel,
  }).lean();
  if (!session || !isLive(session)) throw unauthenticated();
  const user = await UserModel.findById(session.user).lean();
  if (!user) throw unauthenticated();
  if (user.status !== 'active') throw suspended();
  await touch(session);
  return { user, session };
}

export async function refreshSession(
  keys: Keys,
  token: string,
  channel: Channel,
  requestId: string,
): Promise<Access & { refreshToken: string | null; session: SessionRecord }> {
  const now = new Date();
  const hash = hashToken(token);
  const fresh = await RefreshTokenModel.findOneAndUpdate(
    { hash, usedAt: op({ $exists: false }) },
    { $set: { usedAt: now } },
  ).lean();
  const record = fresh ?? (await RefreshTokenModel.findOne({ hash }).lean());
  const session = record && (await SessionModel.findOne({ _id: record.session, channel }).lean());
  if (!session || !isLive(session)) throw sessionExpired();

  const usedAt = fresh ? undefined : record.usedAt;
  if (usedAt && now.getTime() - usedAt.getTime() > GRACE_MS) {
    await endSessions([session._id]);
    await audit({ action: 'session.reuse_detected', target: session.user, requestId });
    throw sessionExpired();
  }

  const user = await UserModel.findById(session.user).lean();
  if (!user) throw sessionExpired();
  if (user.status !== 'active') throw suspended();

  let refreshToken: string | null = null;
  if (fresh) {
    refreshToken = randomToken();
    await RefreshTokenModel.create({
      hash: hashToken(refreshToken),
      session: session._id,
      expiresAt: session.expiresAt,
    });
  }
  await touch(session);
  return { ...(await createAccess(keys, user._id, session._id)), refreshToken, session };
}

export async function endSessions(ids: Types.ObjectId[], tx?: ClientSession): Promise<void> {
  const options = tx ? { session: tx } : {};
  await SessionModel.deleteMany({ _id: op({ $in: ids }) }, options);
  await RefreshTokenModel.deleteMany({ session: op({ $in: ids }) }, options);
}

/** Ends every session of an account, except the one in `keep`. */
export async function endUserSessions(
  user: Types.ObjectId,
  { keep, tx }: { keep?: Types.ObjectId; tx?: ClientSession } = {},
): Promise<number> {
  const sessions = await SessionModel.find({ user }, '_id', tx ? { session: tx } : {}).lean();
  const ids = sessions.map((session) => session._id).filter((id) => !keep?.equals(id));
  await endSessions(ids, tx);
  return ids.length;
}

/** Sensitive actions need a password entered in the last ten minutes. */
export function assertRecentlyAuthenticated({ session }: Auth): void {
  if (Date.now() - session.authenticatedAt.getTime() > 10 * MINUTE) {
    throw new AppError('REAUTH_REQUIRED', 'Please enter your password again.');
  }
}
