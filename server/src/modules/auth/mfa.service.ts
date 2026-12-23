import mongoose, { type Types } from 'mongoose';
import { op } from '../../config/query.js';
import { queueMail } from '../../jobs/outbox.js';
import { AppError } from '../../middleware/errors.js';
import { audit } from '../audit/audit.js';
import { UserModel, type UserRecord } from '../users/user.model.js';
import { MfaCredentialModel } from './auth.models.js';
import { decrypt, encrypt, hashToken, type Keys } from './keys.js';
import { matchTotp, newRecoveryCodes, newTotpSecret, otpauthUrl, toBase32 } from './totp.js';

export const invalidCode = () => new AppError('MFA_CODE_INVALID', 'The code is not valid.');

export async function startMfa(keys: Keys, user: UserRecord) {
  if (user.mfaEnabled) throw new AppError('CONFLICT', 'The second step is already on.');
  const secret = newTotpSecret();
  const owner = user._id.toHexString();
  await MfaCredentialModel.updateOne(
    { user: user._id },
    {
      $set: {
        secret: encrypt(keys.mfa, secret.toString('base64'), owner),
        lastStep: 0,
        recoveryHashes: [],
      },
    },
    { upsert: true },
  );
  return { secret: toBase32(secret), otpauthUrl: otpauthUrl(secret, user.email) };
}

/** Accepts each time step once, even when two requests arrive together. */
async function useTotp(keys: Keys, user: Types.ObjectId, code: string): Promise<boolean> {
  const credential = await MfaCredentialModel.findOne({ user }).select('+secret').lean();
  if (!credential) return false;
  const secret = Buffer.from(decrypt(keys.mfa, credential.secret, user.toHexString()), 'base64');
  const step = matchTotp(secret, code);
  if (step === undefined) return false;
  const used = await MfaCredentialModel.updateOne(
    { user, secret: credential.secret, lastStep: op({ $lt: step }) },
    { $set: { lastStep: step } },
  );
  return used.modifiedCount === 1;
}

async function useRecoveryCode(user: Types.ObjectId, code: string): Promise<boolean> {
  const hash = hashToken(code);
  const used = await MfaCredentialModel.updateOne(
    { user, recoveryHashes: hash },
    { $pull: { recoveryHashes: hash } },
  );
  return used.modifiedCount === 1;
}

export async function assertMfaCode(
  keys: Keys,
  user: Types.ObjectId,
  code: string,
  requestId: string,
): Promise<void> {
  if (/^\d{6}$/.test(code)) {
    if (await useTotp(keys, user, code)) return;
  } else if (await useRecoveryCode(user, code)) {
    await audit({ action: 'mfa.recovery_used', actor: user, target: user, requestId });
    return;
  }
  throw invalidCode();
}

export async function enableMfa(
  keys: Keys,
  user: UserRecord,
  code: string,
  requestId: string,
): Promise<string[]> {
  if (user.mfaEnabled) throw new AppError('CONFLICT', 'The second step is already on.');
  if (!/^\d{6}$/.test(code) || !(await useTotp(keys, user._id, code))) throw invalidCode();
  const codes = newRecoveryCodes();
  await mongoose.connection.transaction(async (tx) => {
    await MfaCredentialModel.updateOne(
      { user: user._id },
      { $set: { enabledAt: new Date(), recoveryHashes: codes.map(hashToken) } },
      { session: tx },
    );
    await UserModel.updateOne({ _id: user._id }, { $set: { mfaEnabled: true } }, { session: tx });
    await audit({ action: 'mfa.enabled', actor: user._id, target: user._id, requestId }, tx);
    await queueMail('mfa_changed', user.email, tx);
  });
  return codes;
}

export async function disableMfa(user: UserRecord, requestId: string): Promise<void> {
  await mongoose.connection.transaction(async (tx) => {
    await MfaCredentialModel.deleteOne({ user: user._id }, { session: tx });
    await UserModel.updateOne({ _id: user._id }, { $set: { mfaEnabled: false } }, { session: tx });
    await audit({ action: 'mfa.disabled', actor: user._id, target: user._id, requestId }, tx);
    await queueMail('mfa_changed', user.email, tx);
  });
}
