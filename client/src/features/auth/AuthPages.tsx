import {
  emailOnlySchema,
  registerSchema,
  resetPasswordSchema,
  signupRoleSchema,
} from '@gurihel/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, sendPublic } from '../../lib/http';
import { Button } from '../../ui/Button';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { TextField } from '../../ui/TextField';
import { AuthCard, FormFailure, Password, TextLink } from './AuthCard';
import { useAuth } from './session';
import { useForm } from './useForm';

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const [role, setRole] = useState<(typeof signupRoleSchema.options)[number]>('customer');
  const [sentTo, setSentTo] = useState<string>();
  const locale = i18n.language === 'en' ? 'en' : 'so';
  const form = useForm(
    registerSchema,
    async (input) => {
      await sendPublic('/auth/register', input);
      setSentTo(input.email);
    },
    { role, locale },
  );

  if (sentTo) return <CheckEmail email={sentTo} kind="resend-verification" />;
  return (
    <AuthCard title={t('auth.register')}>
      <SegmentedControl
        label={t('auth.iAm')}
        value={role}
        options={signupRoleSchema.options.map((value) => ({
          value,
          label: t(`auth.signupRole.${value}`),
        }))}
        onChange={setRole}
      />
      <form noValidate className="grid gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <TextField
          name="name"
          label={t('auth.name')}
          autoComplete="name"
          error={form.fieldError('name')}
        />
        <TextField
          name="email"
          type="email"
          label={t('auth.email')}
          autoComplete="username"
          error={form.fieldError('email')}
        />
        <Password
          name="password"
          label={t('auth.password')}
          hint={t('auth.passwordHint')}
          autoComplete="new-password"
          error={form.fieldError('password')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.register')}
        </Button>
      </form>
      <TextLink to="/account">{t('auth.haveAccount')}</TextLink>
    </AuthCard>
  );
}

function CheckEmail({
  email,
  kind,
}: {
  email: string;
  kind: 'resend-verification' | 'forgot-password';
}) {
  const { t } = useTranslation();
  const again = useMutation({ mutationFn: () => sendPublic(`/auth/${kind}`, { email }) });
  return (
    <AuthCard title={t('auth.checkEmail')}>
      <p role="status">{t('auth.checkEmailHelp', { email })}</p>
      <FormFailure>{again.error ? t(`errors.${errorCode(again.error)}`) : undefined}</FormFailure>
      {again.isSuccess && <p role="status">{t('auth.sentAgain')}</p>}
      <Button loading={again.isPending} onClick={() => again.mutate()}>
        {t('auth.sendAgain')}
      </Button>
      <TextLink to="/account">{t('auth.toSignIn')}</TextLink>
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [sentTo, setSentTo] = useState<string>();
  const form = useForm(emailOnlySchema, async ({ email }) => {
    await sendPublic('/auth/forgot-password', { email });
    setSentTo(email);
  });

  if (sentTo) return <CheckEmail email={sentTo} kind="forgot-password" />;
  return (
    <AuthCard title={t('auth.forgot')}>
      <p className="text-muted">{t('auth.forgotHelp')}</p>
      <form noValidate className="grid gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <TextField
          name="email"
          type="email"
          label={t('auth.email')}
          autoComplete="username"
          error={form.fieldError('email')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.sendLink')}
        </Button>
      </form>
      <TextLink to="/account">{t('auth.toSignIn')}</TextLink>
    </AuthCard>
  );
}

/** Reads the secret from the part after # once, then removes it from the address and the history. */
function useLinkToken(): string {
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') ?? '');
  useEffect(() => {
    if (location.hash) history.replaceState(history.state, '', location.pathname);
  }, []);
  return token;
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const { refreshMe } = useAuth();
  const [done, setDone] = useState(false);
  const form = useForm(
    resetPasswordSchema,
    async (input) => {
      await sendPublic('/auth/reset-password', input);
      await refreshMe();
      setDone(true);
    },
    { token },
  );

  if (done)
    return <Result title={t('auth.passwordChanged')} body={t('auth.passwordChangedHelp')} />;
  if (!token) return <BadLink />;
  return (
    <AuthCard title={t('auth.newPassword')}>
      <form noValidate className="grid gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <Password
          name="password"
          label={t('auth.newPassword')}
          hint={t('auth.passwordHint')}
          autoComplete="new-password"
          error={form.fieldError('password')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.save')}
        </Button>
      </form>
      <TextLink to="/forgot-password">{t('auth.newLink')}</TextLink>
    </AuthCard>
  );
}

/** A press is needed, because some mail programs open links by themselves and would use them up. */
export function VerifyEmailPage() {
  const { t } = useTranslation();
  const token = useLinkToken();
  const { refreshMe } = useAuth();
  const verify = useMutation({
    mutationFn: async () => {
      await sendPublic('/auth/verify-email', { token });
      await refreshMe();
    },
  });

  if (verify.isSuccess) return <Result title={t('auth.verified')} body={t('auth.verifiedHelp')} />;
  if (!token) return <BadLink />;
  return (
    <AuthCard title={t('auth.verifyEmail')}>
      <p className="text-muted">{t('auth.verifyHelp')}</p>
      <FormFailure>{verify.error ? t(`errors.${errorCode(verify.error)}`) : undefined}</FormFailure>
      <Button variant="primary" loading={verify.isPending} onClick={() => verify.mutate()}>
        {t('auth.verifyEmail')}
      </Button>
    </AuthCard>
  );
}

function Result({ title, body }: { title: string; body: string }) {
  const { t } = useTranslation();
  return (
    <AuthCard title={title}>
      <p role="status">{body}</p>
      <TextLink to="/account">{t('auth.toAccount')}</TextLink>
    </AuthCard>
  );
}

function BadLink() {
  const { t } = useTranslation();
  return <Result title={t('auth.badLink')} body={t('errors.TOKEN_INVALID')} />;
}
