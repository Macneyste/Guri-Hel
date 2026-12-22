import type { ReactNode } from 'react';
import { cx } from './cx';

const TONE = {
  neutral: 'border-field-line text-ink',
  success: 'border-success text-success',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
};

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof TONE;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border bg-surface px-2 py-0.5 text-meta font-semibold',
        TONE[tone],
      )}
    >
      {children}
    </span>
  );
}
