import { useId, type ComponentProps } from 'react';
import { cx } from './cx';

interface SelectProps extends Omit<ComponentProps<'select'>, 'id' | 'children'> {
  label: string;
  options: readonly { value: string; label: string }[];
  error?: string | undefined;
}

/** The native control gives phones their own familiar picker. */
export function Select({ label, options, error, className, ...rest }: SelectProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={cx('grid gap-1', className)}>
      <label htmlFor={id} className="text-label font-semibold">
        {label}
      </label>
      <select
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cx(
          'min-h-11 w-full cursor-pointer rounded-field border bg-surface px-3 text-body text-ink',
          'disabled:cursor-not-allowed disabled:opacity-50',
          error ? 'border-danger' : 'border-field-line',
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
