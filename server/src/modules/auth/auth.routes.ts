import {
  changePasswordSchema,
  emailOnlySchema,
  loginSchema,
  mfaCodeSchema,
  mfaLoginSchema,
  mobileLoginSchema,
  mobileMfaLoginSchema,
  mobileRefreshSchema,
  reauthenticateSchema,
  recordIdSchema,
  registerSchema,
  resetPasswordSchema,
  isStaff,
  updateProfileSchema,
  verifyEmailSchema,
  type SessionInfo,
} from '@gurihel/shared';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { op } from '../../config/query.js';
import { AppError } from '../../middleware/errors.js';
import { currentAuth, type Policies } from '../../middleware/policy.js';
import { audit } from '../audit/audit.js';
import { toUser, UserModel } from '../users/user.model.js';
import { SessionModel } from './auth.models.js';
import type { AuthService, Client } from './auth.service.js';
import type { Cookies } from './cookies.js';
import { deviceName } from './device.js';
import { randomToken, type Keys } from './keys.js';
import { disableMfa, enableMfa, startMfa } from './mfa.service.js';
import {
  assertRecentlyAuthenticated,
  createSession,
  endSessions,
  endUserSessions,
  refreshSession,
  type SignedIn,
} from './session.service.js';

export const requestId = (req: Request) => (typeof req.id === 'string' ? req.id : 'unknown');
const clientOf = (req: Request): Client => ({ ip: req.ip ?? 'unknown', requestId: requestId(req) });
const answer = (data: unknown) => ({ data, meta: {} });

const tokensOf = ({ accessToken, accessExpiresAt, refreshToken }: SignedIn) => ({
  accessToken,
  accessExpiresAt,
  refreshToken,
});

interface AuthDependencies {
  policies: Policies;
  service: AuthService;
  cookies: Cookies;
  keys: Keys;
}

/** The website before sign-in, and everything about the account after it. */
export function authRoutes({ policies, service, cookies, keys }: AuthDependencies): Router {
  const { everyone, authenticated } = policies;
  const router = Router();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/csrf', everyone, (req, res) => {
    let binding = cookies.read(req, 'binding');
    if (!binding || !/^[\w-]{24,43}$/.test(binding)) {
      binding = randomToken();
      cookies.set(res, 'binding', binding);
    }
    res.json(answer({ csrfToken: policies.createCsrfToken(binding) }));
  });

  router.post('/register', everyone, async (req, res) => {
    await service.register(registerSchema.parse(req.body), clientOf(req));
    res.status(202).json(answer({}));
  });

  router.post('/login', everyone, async (req, res) => {
    const device = { channel: 'web' as const, device: deviceName(req.get('user-agent')) };
    const result = await service.login(loginSchema.parse(req.body), device, clientOf(req));
    if ('challengeId' in result) {
      cookies.set(res, 'mfa', result.challengeId, new Date(Date.now() + 300_000));
      res.json(answer({ mfaRequired: true }));
      return;
    }
    cookies.signIn(res, result);
    res.json(answer({ user: toUser(result.user) }));
  });

  router.post('/mfa', everyone, async (req, res) => {
    const { code } = mfaLoginSchema.parse(req.body);
    const challenge = cookies.read(req, 'mfa') ?? '';
    const result = await service.finishMfa(challenge, code, 'web', clientOf(req));
    cookies.signIn(res, result);
    res.json(answer({ user: toUser(result.user) }));
  });

  router.post('/refresh', everyone, async (req, res) => {
    const token = cookies.read(req, 'refresh');
    try {
      if (!token) throw new AppError('SESSION_EXPIRED', 'Please sign in again.');
      const result = await refreshSession(keys, token, 'web', requestId(req));
      cookies.set(res, 'access', result.accessToken, result.accessExpiresAt);
      if (result.refreshToken) {
        cookies.set(res, 'refresh', result.refreshToken, result.session.expiresAt);
      }
      res.status(204).end();
    } catch (error) {
      if (error instanceof AppError) cookies.signOut(res);
      throw error;
    }
  });

  router.post('/resend-verification', everyone, async (req, res) => {
    const { email } = emailOnlySchema.parse(req.body);
    await service.requestMail('verify_email', email, clientOf(req));
    res.status(202).json(answer({}));
  });
  router.post('/forgot-password', everyone, async (req, res) => {
    const { email } = emailOnlySchema.parse(req.body);
    await service.requestMail('reset_password', email, clientOf(req));
    res.status(202).json(answer({}));
  });
  router.post('/verify-email', everyone, async (req, res) => {
    await service.verifyEmail(verifyEmailSchema.parse(req.body).token, clientOf(req));
    res.status(204).end();
  });
  router.post('/reset-password', everyone, async (req, res) => {
    const { token, password } = resetPasswordSchema.parse(req.body);
    await service.resetPassword(token, password, clientOf(req));
    res.status(204).end();
  });

  router.get('/me', authenticated, (_req, res) => {
    res.json(answer(toUser(currentAuth(res).user)));
  });
  router.patch('/me', authenticated, async (req, res) => {
    const { name, locale } = updateProfileSchema.parse(req.body);
    const user = await UserModel.findByIdAndUpdate(
      currentAuth(res).user._id,
      { $set: { ...(name && { name }), ...(locale && { locale }) } },
      { returnDocument: 'after' },
    ).lean();
    if (!user) throw new AppError('NOT_FOUND', 'This account does not exist.');
    res.json(answer(toUser(user)));
  });

  router.post('/logout', authenticated, async (_req, res) => {
    const { session } = currentAuth(res);
    await endSessions([session._id]);
    if (session.channel === 'web') cookies.signOut(res);
    res.status(204).end();
  });

  router.get('/sessions', authenticated, async (_req, res) => {
    const { user, session } = currentAuth(res);
    const sessions = await SessionModel.find({
      user: user._id,
      expiresAt: op({ $gt: new Date() }),
    })
      .sort({ lastSeenAt: -1 })
      .limit(100)
      .lean();
    const data: SessionInfo[] = sessions.map((entry) => ({
      id: entry._id.toHexString(),
      device: entry.device,
      channel: entry.channel,
      current: entry._id.equals(session._id),
      createdAt: entry.createdAt.toISOString(),
      lastSeenAt: entry.lastSeenAt.toISOString(),
    }));
    res.json(answer(data));
  });
  router.delete('/sessions/:id', authenticated, async (req, res) => {
    const { user, session } = currentAuth(res);
    const id = recordIdSchema.safeParse(req.params.id);
    const target =
      id.success && (await SessionModel.findOne({ _id: id.data, user: user._id }).lean());
    if (!target) throw new AppError('NOT_FOUND', 'This session does not exist.');
    await endSessions([target._id]);
    await audit({
      action: 'session.revoked',
      actor: user._id,
      target: user._id,
      requestId: requestId(req),
    });
    if (target._id.equals(session._id) && session.channel === 'web') cookies.signOut(res);
    res.status(204).end();
  });
  router.delete('/sessions', authenticated, async (req, res) => {
    const { user, session } = currentAuth(res);
    const count = await endUserSessions(user._id, { keep: session._id });
    await audit({
      action: 'session.revoked',
      actor: user._id,
      target: user._id,
      requestId: requestId(req),
      details: { count: String(count) },
    });
    res.status(204).end();
  });

  router.post('/change-password', authenticated, async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    await service.changePassword(currentAuth(res), input, clientOf(req));
    res.status(204).end();
  });
  router.post('/reauthenticate', authenticated, async (req, res) => {
    const input = reauthenticateSchema.parse(req.body);
    await service.reauthenticate(currentAuth(res), input, clientOf(req));
    res.status(204).end();
  });

  router.post('/mfa/setup', authenticated, async (_req, res) => {
    const auth = currentAuth(res);
    assertRecentlyAuthenticated(auth);
    res.json(answer(await startMfa(keys, auth.user)));
  });
  router.post('/mfa/enable', authenticated, async (req, res) => {
    const auth = currentAuth(res);
    assertRecentlyAuthenticated(auth);
    const { code } = z.strictObject({ code: mfaCodeSchema }).parse(req.body);
    const recoveryCodes = await service.limitMfa(auth.user._id, () =>
      enableMfa(keys, auth.user, code, requestId(req)),
    );
    // The account can do more now, so every old session ends and this device gets a new one.
    await endUserSessions(auth.user._id);
    const { channel, device } = auth.session;
    const next = await createSession(keys, { ...auth.user, mfaEnabled: true }, { channel, device });
    if (channel === 'web') cookies.signIn(res, next);
    res.json(answer({ recoveryCodes, ...(channel === 'mobile' && { tokens: tokensOf(next) }) }));
  });
  router.post('/mfa/disable', authenticated, async (req, res) => {
    const auth = currentAuth(res);
    assertRecentlyAuthenticated(auth);
    if (isStaff(auth.user.role)) {
      throw new AppError('FORBIDDEN', 'Staff accounts always need the second step.');
    }
    await disableMfa(auth.user, requestId(req));
    res.status(204).end();
  });

  return router;
}

/** Sign-in for the phone app. It is the only place that puts tokens in an answer. */
export function mobileAuthRoutes({ policies, service, keys }: AuthDependencies): Router {
  const { phoneApp } = policies;
  const router = Router();

  const send = (res: Response, result: SignedIn | { challengeId: string }) => {
    res.json(
      answer(
        'challengeId' in result
          ? { mfaRequired: true, challengeId: result.challengeId }
          : { ...tokensOf(result), user: toUser(result.user) },
      ),
    );
  };

  router.post('/register', phoneApp, async (req, res) => {
    await service.register(registerSchema.parse(req.body), clientOf(req));
    res.status(202).json(answer({}));
  });
  router.post('/login', phoneApp, async (req, res) => {
    const { deviceName: device, ...input } = mobileLoginSchema.parse(req.body);
    send(res, await service.login(input, { channel: 'mobile', device }, clientOf(req)));
  });
  router.post('/mfa', phoneApp, async (req, res) => {
    const { challengeId, code } = mobileMfaLoginSchema.parse(req.body);
    send(res, await service.finishMfa(challengeId, code, 'mobile', clientOf(req)));
  });
  router.post('/refresh', phoneApp, async (req, res) => {
    const { refreshToken } = mobileRefreshSchema.parse(req.body);
    const next = await refreshSession(keys, refreshToken, 'mobile', requestId(req));
    res.json(
      answer({
        accessToken: next.accessToken,
        accessExpiresAt: next.accessExpiresAt,
        refreshToken: next.refreshToken,
      }),
    );
  });
  router.post('/resend-verification', phoneApp, async (req, res) => {
    const { email } = emailOnlySchema.parse(req.body);
    await service.requestMail('verify_email', email, clientOf(req));
    res.status(202).json(answer({}));
  });
  router.post('/forgot-password', phoneApp, async (req, res) => {
    const { email } = emailOnlySchema.parse(req.body);
    await service.requestMail('reset_password', email, clientOf(req));
    res.status(202).json(answer({}));
  });

  return router;
}
