import { loginSchema, mfaLoginSchema } from '@gurihel/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/TextField';
import { AuthCard, FormFailure, Password, TextLink } from './AuthCard';
import { useAuth } from './session';
import { useForm } from './useForm';

export function LoginPanel() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const [codeNeeded, setCodeNeeded] = useState(false);
  const form = useForm(loginSchema, async (input) => {
    if ((await login(input)) === 'code needed') setCodeNeeded(true);
  });

  if (codeNeeded) return <CodeForm onBack={() => setCodeNeeded(false)} />;
  return (
    <AuthCard title={t('auth.signIn')}>
      <form noValidate className="grid gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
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
          autoComplete="current-password"
          error={form.fieldError('password')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.signIn')}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-x-4">
        <TextLink to="/register">{t('auth.register')}</TextLink>
        <TextLink to="/forgot-password">{t('auth.forgot')}</TextLink>
      </div>
    </AuthCard>
  );
}

function CodeForm({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { enterCode } = useAuth();
  const form = useForm(mfaLoginSchema, ({ code }) => enterCode(code));
  return (
    <AuthCard title={t('auth.secondStep')}>
      <p className="text-muted">{t('auth.codeHelp')}</p>
      <form noValidate className="grid gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <TextField
          name="code"
          label={t('auth.code')}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          error={form.fieldError('code')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.continue')}
        </Button>
        <Button variant="ghost" onClick={onBack}>
          {t('auth.back')}
        </Button>
      </form>
    </AuthCard>
  );
}
