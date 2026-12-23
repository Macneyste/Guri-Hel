import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PasswordField } from '../../ui/PasswordField';
import type { TextFieldProps } from '../../ui/TextField';

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md gap-4 rounded-card border border-line bg-surface p-4 md:p-6">
      <h1 className="text-page">{title}</h1>
      {children}
    </div>
  );
}

export function FormFailure({ children }: { children: string | undefined }) {
  // The region exists before the message, so screen readers announce it.
  return (
    <div role="alert">
      {children && (
        <p className="rounded-field border border-danger p-3 text-label text-danger">{children}</p>
      )}
    </div>
  );
}

export function Password(props: Omit<TextFieldProps, 'type' | 'trailing'>) {
  const { t } = useTranslation();
  return (
    <PasswordField
      {...props}
      showLabel={t('common.showPassword')}
      hideLabel={t('common.hidePassword')}
    />
  );
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
    >
      {children}
    </Link>
  );
}
