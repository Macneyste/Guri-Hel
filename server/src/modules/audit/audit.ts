import { model, Schema, type ClientSession, type Types } from 'mongoose';

export const AUDIT_ACTIONS = [
  'account.registered',
  'login.succeeded',
  'login.failed',
  'login.mfa_failed',
  'session.reuse_detected',
  'session.revoked',
  'password.changed',
  'password.reset',
  'mfa.enabled',
  'mfa.disabled',
  'mfa.recovery_used',
  'user.role_changed',
  'user.suspended',
  'user.reactivated',
  'admin.created',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const auditSchema = new Schema({
  action: { type: String, enum: AUDIT_ACTIONS, required: true },
  actor: { type: Schema.Types.ObjectId, index: true },
  target: { type: Schema.Types.ObjectId, index: true },
  at: { type: Date, required: true },
  requestId: { type: String, required: true },
  /** Short, safe facts such as roles. Never an email, a phone number or a token. */
  details: { type: Map, of: String, default: {} },
});

const refuse = () => {
  throw new Error('The audit log only grows.');
};
auditSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'findOneAndReplace',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ],
  refuse,
);
auditSchema.pre('save', function () {
  if (!this.isNew) refuse();
});
export const AuditModel = model('AuditLog', auditSchema);

export interface AuditEntry {
  action: AuditAction;
  actor?: Types.ObjectId | undefined;
  target?: Types.ObjectId | undefined;
  requestId: string;
  details?: Record<string, string>;
}

export async function audit(
  { actor, target, ...entry }: AuditEntry,
  session?: ClientSession,
): Promise<void> {
  await AuditModel.create(
    [{ ...entry, ...(actor && { actor }), ...(target && { target }), at: new Date() }],
    session ? { session } : {},
  );
}
