import { useId, useState, type KeyboardEvent } from 'react';
import { cx } from './cx';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Other spellings that also match, such as "Mogadishu" for "Muqdisho". */
  aliases?: readonly string[];
}

interface ComboboxProps {
  label: string;
  options: readonly ComboboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  emptyText: string;
  placeholder?: string;
}

const normalize = (text: string) => text.trim().toLocaleLowerCase('so');

export function Combobox(props: ComboboxProps) {
  const { label, options, value, onChange, emptyText, placeholder } = props;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const selectedLabel = options.find((option) => option.value === value)?.label ?? '';
  const wanted = normalize(query ?? '');
  const matches = options.filter((option) =>
    [option.label, ...(option.aliases ?? [])].some((name) => normalize(name).includes(wanted)),
  );

  function close() {
    setOpen(false);
    setQuery(null);
    setActive(0);
  }

  function choose(option: ComboboxOption | undefined) {
    if (!option) return;
    onChange(option.value);
    close();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + matches.length) % Math.max(matches.length, 1));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      choose(matches[active]);
    } else if (event.key === 'Escape' && open) {
      // Close only this list, not a dialog around it.
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div className="relative grid gap-1">
      <label htmlFor={id} className="text-label font-semibold">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={query ?? selectedLabel}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onBlur={close}
        className="min-h-11 w-full rounded-field border border-field-line bg-surface px-3 text-body text-ink placeholder:text-muted"
      />
      <div
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        hidden={!open || matches.length === 0}
        className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-field border border-line bg-surface p-1 shadow-float"
      >
        {matches.map((option, index) => (
          // The input keeps focus and handles every key, as the ARIA combobox pattern asks.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
          <div
            key={option.value}
            id={`${id}-${index}`}
            role="option"
            aria-selected={option.value === value}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(option)}
            className={cx(
              'flex min-h-11 cursor-pointer items-center rounded-field px-3 hover:bg-canvas',
              index === active && 'bg-canvas font-semibold',
            )}
          >
            {option.label}
          </div>
        ))}
      </div>
      {/* Always present, so a screen reader hears the change. */}
      <p role="status" className="text-label text-muted">
        {open && matches.length === 0 ? emptyText : ''}
      </p>
    </div>
  );
}
