import { model, Schema, type InferSchemaType, type Types } from 'mongoose';

const userId = { type: Schema.Types.ObjectId, ref: 'User', required: true } as const;
/** MongoDB removes the record by itself once this moment has passed. */
const expiresAt = { type: Date, required: true, index: { expires: 0 } } as const;

/** Signing out or revoking deletes the record, and every request looks it up. */
const sessionSchema = new Schema({
  user: { ...userId, index: true },
  channel: { type: String, enum: ['web', 'mobile'], required: true },
  device: { type: String, required: true },
  createdAt: { type: Date, required: true },
  lastSeenAt: { type: Date, required: true },
  /** The last moment the person proved who they are. */
  authenticatedAt: { type: Date, required: true },
  idleMs: { type: Number, required: true },
  expiresAt,
});
export type SessionRecord = InferSchemaType<typeof sessionSchema> & { _id: Types.ObjectId };
export const SessionModel = model('Session', sessionSchema);

/** Used tokens stay until the session ends, so that a second use is noticed. */
const refreshTokenSchema = new Schema({
  hash: { type: String, required: true, unique: true },
  session: { type: Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
  usedAt: { type: Date },
  expiresAt,
});
export const RefreshTokenModel = model('RefreshToken', refreshTokenSchema);

/** Single-use secrets from an email link, and sign-ins that wait for the second step. */
const authTokenSchema = new Schema({
  hash: { type: String, required: true, unique: true },
  purpose: {
    type: String,
    enum: ['verify_email', 'reset_password', 'mfa_login'],
    required: true,
  },
  user: userId,
  attempts: { type: Number, required: true, default: 0 },
  channel: { type: String, enum: ['web', 'mobile'] },
  device: { type: String },
  expiresAt,
});
authTokenSchema.index({ user: 1, purpose: 1 });
export const AuthTokenModel = model('AuthToken', authTokenSchema);

const mfaCredentialSchema = new Schema(
  {
    user: { ...userId, unique: true },
    /** Encrypted, see `keys.ts`. */
    secret: { type: String, required: true, select: false },
    enabledAt: { type: Date },
    lastStep: { type: Number, required: true, default: 0 },
    recoveryHashes: { type: [String], required: true, default: [], select: false },
  },
  { timestamps: true },
);
export const MfaCredentialModel = model('MfaCredential', mfaCredentialSchema);
