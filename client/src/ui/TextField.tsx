import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from './cx';

export interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** Shown inside the field on the right, for example a "show password" button. */
  trailing?: ReactNode;
}

export function TextField({ label, hint, error, trailing, className, ...rest }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = cx(hint && hintId, error && errorId);

  return (
    <div className={cx('grid gap-1', className)}>
      <label htmlFor={id} className="text-label font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          {...rest}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cx(
            'min-h-11 w-full rounded-field border bg-surface px-3 text-body text-ink',
            'placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50',
            error ? 'border-danger' : 'border-field-line',
            trailing != null && 'pr-12',
          )}
        />
        {trailing != null && <div className="absolute inset-y-0 right-0">{trailing}</div>}
      </div>
      {hint && (
        <p id={hintId} className="text-label text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
