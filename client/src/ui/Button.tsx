import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';

const VARIANT = {
  primary: 'bg-action text-on-action border-action min-h-12',
  secondary: 'bg-surface text-ink border-field-line hover:border-action',
  accent: 'bg-accent text-on-accent border-accent',
  danger: 'bg-surface text-danger border-danger',
  ghost: 'bg-transparent text-ink border-transparent hover:border-line',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANT;
  /** Shows progress and ignores further clicks, while the button keeps keyboard focus. */
  loading?: boolean;
  icon?: ReactNode;
  /** A fixed square for a button that holds only an icon. */
  square?: boolean;
}

export function Button({
  variant = 'secondary',
  loading = false,
  icon,
  square = false,
  className,
  children,
  type = 'button',
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => {
        // preventDefault also stops a second submit of the surrounding form.
        if (loading) event.preventDefault();
        else onClick?.(event);
      }}
      className={cx(
        'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border',
        'text-label font-semibold transition-colors duration-200',
        'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-progress',
        square ? 'size-11 shrink-0' : 'px-4 py-2',
        VARIANT[variant],
        className,
      )}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
