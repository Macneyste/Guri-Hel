import { changePasswordSchema, type User } from '@gurihel/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../../lib/format';
import { errorCode, sendPrivate, sendPublic } from '../../lib/http';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { ErrorState, Skeleton } from '../../ui/States';
import { useToast } from '../../ui/Toast';
import { FormFailure, Password } from '../auth/AuthCard';
import { LoginPanel } from '../auth/LoginPanel';
import { meQuery, sessionsQuery, useAuth } from '../auth/session';
import { useForm } from '../auth/useForm';
import { MfaSection } from './MfaSection';
import { Section } from './Section';

export function AccountPage() {
  const { t } = useTranslation();
  const me = useQuery(meQuery);
  if (me.isPending) {
    return (
      <div aria-busy="true" className="mx-auto grid max-w-md gap-4">
        <h1 className="sr-only">{t('nav.account')}</h1>
        <Skeleton className="h-10" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (me.isError) {
    return (
      <ErrorState
        title={t(`errors.${errorCode(me.error)}`)}
        action={<Button onClick={() => void me.refetch()}>{t('common.retry')}</Button>}
      />
    );
  }
  return me.data ? <Account user={me.data} /> : <LoginPanel />;
}

function Account({ user }: { user: User }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { logout } = useAuth();
  const leave = useMutation({
    mutationFn: logout,
    onError: (error) => toast(t(`errors.${errorCode(error)}`), 'danger'),
  });
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-page">{t('nav.account')}</h1>
      <Section title={user.name}>
        <p className="break-all text-muted">{user.email}</p>
        <Badge>{t(`auth.role.${user.role}`)}</Badge>
        {!user.emailVerified && <VerifyNotice email={user.email} />}
        {user.mfaSetupRequired && <p className="text-warning">{t('auth.staffNeedsMfa')}</p>}
        <Button loading={leave.isPending} onClick={() => leave.mutate()}>
          {t('auth.signOut')}
        </Button>
      </Section>
      <MfaSection user={user} />
      <PasswordSection />
      <SessionsSection />
    </div>
  );
}

function VerifyNotice({ email }: { email: string }) {
  const { t } = useTranslation();
  const send = useMutation({
    mutationFn: () => sendPublic('/auth/resend-verification', { email }),
  });
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-warning">{t('auth.notVerified')}</p>
      <FormFailure>{send.error ? t(`errors.${errorCode(send.error)}`) : undefined}</FormFailure>
      {send.isSuccess ? (
        <p role="status">{t('auth.checkEmailHelp', { email })}</p>
      ) : (
        <Button loading={send.isPending} onClick={() => send.mutate()}>
          {t('auth.sendLink')}
        </Button>
      )}
    </div>
  );
}

function PasswordSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const { refreshMe } = useAuth();
  const element = useRef<HTMLFormElement>(null);
  const form = useForm(changePasswordSchema, async (input) => {
    await sendPrivate('POST', '/auth/change-password', input);
    element.current?.reset();
    toast(t('auth.passwordChanged'), 'success');
    await refreshMe();
  });
  return (
    <Section title={t('auth.changePassword')}>
      <form ref={element} noValidate className="grid w-full gap-4" onSubmit={form.onSubmit}>
        <FormFailure>{form.failure}</FormFailure>
        <Password
          name="currentPassword"
          label={t('auth.currentPassword')}
          autoComplete="current-password"
          error={form.fieldError('currentPassword')}
        />
        <Password
          name="password"
          label={t('auth.newPassword')}
          hint={t('auth.passwordHint')}
          autoComplete="new-password"
          error={form.fieldError('password')}
        />
        <Button type="submit" loading={form.pending}>
          {t('auth.save')}
        </Button>
      </form>
    </Section>
  );
}

function SessionsSection() {
  const { t } = useTranslation();
  const { date } = useFormat();
  const { endSession } = useAuth();
  const sessions = useQuery(sessionsQuery);
  const end = useMutation({ mutationFn: (id: string | undefined) => endSession(id) });
  const failure = end.error ?? sessions.error;
  return (
    <Section title={t('auth.devices')}>
      <FormFailure>{failure ? t(`errors.${errorCode(failure)}`) : undefined}</FormFailure>
      <ul className="grid w-full gap-3" aria-busy={sessions.isPending}>
        {sessions.data?.map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"
          >
            <div>
              <p className="font-semibold">{session.device}</p>
              <p className="text-label text-muted">
                {session.current
                  ? t('auth.thisDevice')
                  : t('auth.lastSeen', { date: date(session.lastSeenAt) })}
              </p>
            </div>
            {!session.current && (
              <Button
                aria-label={t('auth.signOutDevice', { device: session.device })}
                loading={end.isPending && end.variables === session.id}
                onClick={() => end.mutate(session.id)}
              >
                {t('auth.signOut')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.data && sessions.data.length > 1 && (
        <Button
          variant="danger"
          loading={end.isPending && end.variables === undefined}
          onClick={() => end.mutate(undefined)}
        >
          {t('auth.signOutOthers')}
        </Button>
      )}
    </Section>
  );
}
