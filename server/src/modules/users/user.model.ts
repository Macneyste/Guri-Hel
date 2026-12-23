import { isStaff, ROLES, type User } from '@gurihel/shared';
import { model, Schema, type InferSchemaType, type Types } from 'mongoose';

const userSchema = new Schema(
  {
    /** Always lower case, see `emailSchema`. */
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true, select: false },
    /** Whether the password was long enough for staff when it was set. */
    staffPassword: { type: Boolean, required: true },
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: ['active', 'suspended'], required: true, default: 'active' },
    locale: { type: String, enum: ['so', 'en'], required: true },
    emailVerifiedAt: { type: Date },
    mfaEnabled: { type: Boolean, required: true, default: false },
    demo: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);
userSchema.index({ role: 1, _id: -1 });
export type UserRecord = Omit<InferSchemaType<typeof userSchema>, 'passwordHash'> & {
  _id: Types.ObjectId;
};
export const UserModel = model('User', userSchema);

export const toUser = (user: UserRecord): User => ({
  id: user._id.toHexString(),
  name: user.name,
  email: user.email,
  emailVerified: Boolean(user.emailVerifiedAt),
  role: user.role,
  locale: user.locale,
  mfaEnabled: user.mfaEnabled,
  mfaSetupRequired: isStaff(user.role) && !user.mfaEnabled,
});
