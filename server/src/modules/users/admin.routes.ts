import {
  adminUsersQuerySchema,
  auditQuerySchema,
  isStaff,
  recordIdSchema,
  setRoleSchema,
  type Role,
} from '@gurihel/shared';
import { Router, type Request } from 'express';
import mongoose, { model, Schema, type ClientSession } from 'mongoose';
import { op } from '../../config/query.js';
import { AppError } from '../../middleware/errors.js';
import { currentAuth, type Policies } from '../../middleware/policy.js';
import { audit, AuditModel } from '../audit/audit.js';
import { requestId } from '../auth/auth.routes.js';
import { assertRecentlyAuthenticated, endUserSessions } from '../auth/session.service.js';
import { toUser, UserModel, type UserRecord } from './user.model.js';

const missing = () => new AppError('NOT_FOUND', 'This account does not exist.');

/** Two staff changes at the same moment both write here, so MongoDB lets only one finish. */
const LockModel = model(
  'Lock',
  new Schema({ _id: { type: String, required: true }, version: { type: Number, default: 0 } }),
);

async function assertSuperAdminRemains(tx: ClientSession): Promise<void> {
  await LockModel.updateOne(
    { _id: 'staff' },
    { $inc: { version: 1 } },
    { upsert: true, session: tx },
  );
  const left = await UserModel.countDocuments(
    { role: 'super_admin', status: 'active' },
    { session: tx },
  );
  if (left === 0) throw new AppError('CONFLICT', 'One active super admin must remain.');
}

async function findTarget(req: Request, actor: UserRecord): Promise<UserRecord> {
  const id = recordIdSchema.safeParse(req.params.id);
  const target = id.success && (await UserModel.findById(id.data).lean());
  if (!target) throw missing();
  if (target._id.equals(actor._id)) {
    throw new AppError('FORBIDDEN', 'You cannot change your own role or status.');
  }
  return target;
}

export function adminRoutes({ permission }: Policies): Router {
  const router = Router();

  router.get('/users', permission('users:read'), async (req, res) => {
    const { role, cursor, limit } = adminUsersQuerySchema.parse(req.query);
    const users = await UserModel.find({
      ...(role && { role }),
      ...(cursor && { _id: op({ $lt: new mongoose.Types.ObjectId(cursor) }) }),
    })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = users.slice(0, limit);
    res.json({
      data: page.map((user) => ({
        ...toUser(user),
        status: user.status,
        createdAt: user.createdAt.toISOString(),
      })),
      meta: { nextCursor: users.length > limit ? (page.at(-1)?._id.toHexString() ?? null) : null },
    });
  });

  router.patch('/users/:id/role', permission('users:set_role'), async (req, res) => {
    const auth = currentAuth(res);
    assertRecentlyAuthenticated(auth);
    const { role } = setRoleSchema.parse(req.body);
    const target = await findTarget(req, auth.user);
    if (isStaff(role) && !(target.staffPassword && target.emailVerifiedAt)) {
      throw new AppError('CONFLICT', 'Staff need a verified email and a 15 character password.');
    }
    await mongoose.connection.transaction(async (tx) => {
      const before = await UserModel.findOneAndUpdate(
        { _id: target._id },
        { $set: { role } },
        { session: tx, returnDocument: 'before' },
      ).lean();
      if (!before) throw missing();
      await assertSuperAdminRemains(tx);
      await endUserSessions(target._id, { tx });
      const details: Record<'from' | 'to', Role> = { from: before.role, to: role };
      await audit(
        {
          action: 'user.role_changed',
          actor: auth.user._id,
          target: target._id,
          requestId: requestId(req),
          details,
        },
        tx,
      );
    });
    res.status(204).end();
  });

  const setStatus = (status: 'active' | 'suspended') =>
    async function handle(req: Request, actor: UserRecord) {
      const target = await findTarget(req, actor);
      if (isStaff(target.role) && actor.role !== 'super_admin') {
        throw new AppError('FORBIDDEN', 'Only a super admin may do this to staff.');
      }
      await mongoose.connection.transaction(async (tx) => {
        const changed = await UserModel.updateOne(
          // The role is part of the filter: a promotion in between must not slip through.
          { _id: target._id, role: target.role },
          { $set: { status } },
          { session: tx },
        );
        if (changed.matchedCount === 0) throw new AppError('CONFLICT', 'Please try again.');
        await assertSuperAdminRemains(tx);
        if (status === 'suspended') await endUserSessions(target._id, { tx });
        await audit(
          {
            action: status === 'suspended' ? 'user.suspended' : 'user.reactivated',
            actor: actor._id,
            target: target._id,
            requestId: requestId(req),
          },
          tx,
        );
      });
    };
  const suspend = setStatus('suspended');
  const reactivate = setStatus('active');
  router.post('/users/:id/suspend', permission('users:suspend'), async (req, res) => {
    await suspend(req, currentAuth(res).user);
    res.status(204).end();
  });
  router.post('/users/:id/reactivate', permission('users:suspend'), async (req, res) => {
    await reactivate(req, currentAuth(res).user);
    res.status(204).end();
  });

  router.get('/audit-logs', permission('audit:read'), async (req, res) => {
    const { cursor, limit } = auditQuerySchema.parse(req.query);
    const entries = await AuditModel.find(
      cursor ? { _id: op({ $lt: new mongoose.Types.ObjectId(cursor) }) } : {},
    )
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    const page = entries.slice(0, limit);
    res.json({
      data: page.map((entry) => ({
        id: entry._id.toHexString(),
        action: entry.action,
        actor: entry.actor?.toHexString() ?? null,
        target: entry.target?.toHexString() ?? null,
        at: entry.at.toISOString(),
        requestId: entry.requestId,
        details: entry.details,
      })),
      meta: {
        nextCursor: entries.length > limit ? (page.at(-1)?._id.toHexString() ?? null) : null,
      },
    });
  });

  return router;
}
