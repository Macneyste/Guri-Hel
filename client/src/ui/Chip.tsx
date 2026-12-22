import type { ComponentProps } from 'react';
import { cx } from './cx';

interface ChipProps extends ComponentProps<'button'> {
  selected: boolean;
}

export function Chip({ selected, className, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={selected}
      className={cx(
        'min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-label font-semibold whitespace-nowrap',
        'transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50',
        selected
          ? 'border-action bg-action text-on-action'
          : 'border-field-line bg-surface text-ink hover:border-action',
        className,
      )}
    />
  );
}
