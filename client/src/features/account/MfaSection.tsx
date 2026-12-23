import { mfaLoginSchema, reauthenticateSchema, type User } from '@gurihel/shared';
import { useMutation } from '@tanstack/react-query';
import qrcode from 'qrcode-generator';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, sendPrivate } from '../../lib/http';
import { Button } from '../../ui/Button';
import { TextField } from '../../ui/TextField';
import { FormFailure, Password } from '../auth/AuthCard';
import { useAuth } from '../auth/session';
import { useForm } from '../auth/useForm';
import { Section } from './Section';

export function MfaSection({ user }: { user: User }) {
  const { t } = useTranslation();
  const { startMfa, disableMfa, refreshMe } = useAuth();
  const [codes, setCodes] = useState<string[]>();
  const start = useMutation({ mutationFn: startMfa });
  const disable = useMutation({ mutationFn: disableMfa });
  const action = user.mfaEnabled ? disable : start;
  const isStaff = user.role === 'admin' || user.role === 'super_admin';

  let content;
  if (codes) {
    content = (
      <>
        <p>{t('auth.recoveryHelp')}</p>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Button
          variant="primary"
          onClick={() => {
            setCodes(undefined);
            start.reset();
            void refreshMe();
          }}
        >
          {t('auth.savedCodes')}
        </Button>
      </>
    );
  } else if (action.error && errorCode(action.error) === 'REAUTH_REQUIRED') {
    content = <PasswordAgain withCode={user.mfaEnabled} onDone={() => action.mutate()} />;
  } else if (!user.mfaEnabled && start.data) {
    content = <Setup {...start.data} onDone={setCodes} />;
  } else {
    content = (
      <>
        <p className="text-muted">{t(user.mfaEnabled ? 'auth.mfaOn' : 'auth.mfaHelp')}</p>
        <FormFailure>
          {action.error ? t(`errors.${errorCode(action.error)}`) : undefined}
        </FormFailure>
        {!(user.mfaEnabled && isStaff) && (
          <Button
            variant={user.mfaEnabled ? 'danger' : 'primary'}
            loading={action.isPending}
            onClick={() => action.mutate()}
          >
            {t(user.mfaEnabled ? 'auth.mfaDisable' : 'auth.mfaEnable')}
          </Button>
        )}
      </>
    );
  }
  return <Section title={t('auth.secondStep')}>{content}</Section>;
}

function PasswordAgain({ withCode, onDone }: { withCode: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const form = useForm(reauthenticateSchema, async (input) => {
    await sendPrivate('POST', '/auth/reauthenticate', input);
    onDone();
  });
  return (
    <form noValidate className="grid w-full gap-4" onSubmit={form.onSubmit}>
      <p>{t('errors.REAUTH_REQUIRED')}</p>
      <FormFailure>{form.failure}</FormFailure>
      <Password
        name="password"
        label={t('auth.password')}
        autoComplete="current-password"
        error={form.fieldError('password')}
      />
      {withCode && (
        <TextField
          name="code"
          label={t('auth.code')}
          autoComplete="one-time-code"
          error={form.fieldError('code')}
        />
      )}
      <Button type="submit" variant="primary" loading={form.pending}>
        {t('auth.continue')}
      </Button>
    </form>
  );
}

function Setup({
  secret,
  otpauthUrl,
  onDone,
}: {
  secret: string;
  otpauthUrl: string;
  onDone: (codes: string[]) => void;
}) {
  const { t } = useTranslation();
  const { enableMfa } = useAuth();
  const form = useForm(mfaLoginSchema, async ({ code }) => onDone(await enableMfa(code)));
  return (
    <>
      <p>{t('auth.scanHelp')}</p>
      <QrCode text={otpauthUrl} label={t('auth.qrLabel')} />
      <p>
        {t('auth.typeSecret')}{' '}
        <code className="font-semibold break-all" data-testid="mfa-secret">
          {secret}
        </code>
      </p>
      <form noValidate className="grid w-full gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <TextField
          name="code"
          label={t('auth.sixDigits')}
          inputMode="numeric"
          autoComplete="one-time-code"
          error={form.fieldError('code')}
        />
        <Button type="submit" variant="primary" loading={form.pending}>
          {t('auth.mfaEnable')}
        </Button>
      </form>
    </>
  );
}

/** Drawn here, so the secret never goes to a QR code service. */
function QrCode({ text, label }: { text: string; label: string }) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  let path = '';
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (code.isDark(row, column)) path += `M${column} ${row}h1v1h-1z`;
    }
  }
  // Scanners need dark squares on white with an empty border, in both themes.
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      className="w-52 max-w-full rounded-field bg-white text-black"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
