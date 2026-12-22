import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';

interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'children'> {
  children: ReactNode;
}

export function Checkbox({ children, className, ...rest }: CheckboxProps) {
  return (
    <label
      className={cx(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-50',
        className,
      )}
    >
      <input {...rest} type="checkbox" className="size-5 shrink-0 accent-action" />
      <span>{children}</span>
    </label>
  );
}

/** A checkbox that reads as on or off, for settings that apply at once. */
export function Switch({ children, className, ...rest }: CheckboxProps) {
  return (
    <label
      className={cx(
        'inline-flex min-h-11 cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-50',
        className,
      )}
    >
      <input
        {...rest}
        type="checkbox"
        role="switch"
        className={cx(
          'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-field-line bg-surface',
          'transition-colors duration-200 checked:border-action checked:bg-action',
          'before:absolute before:top-0.75 before:left-1 before:size-5 before:rounded-full before:bg-field-line',
          'before:transition-transform before:duration-200 checked:before:translate-x-4.5 checked:before:bg-on-action',
        )}
      />
      <span>{children}</span>
    </label>
  );
}
