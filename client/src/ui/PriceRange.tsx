import { TextField } from './TextField';

export interface PriceRangeValue {
  min: string;
  max: string;
}

interface PriceRangeProps {
  legend: string;
  minLabel: string;
  maxLabel: string;
  value: PriceRangeValue;
  onChange: (value: PriceRangeValue) => void;
  error?: string | undefined;
}

const digits = (text: string) => text.replace(/\D/g, '').slice(0, 9);

/** Whole currency units as text. The owner of the form turns them into cents. */
export function PriceRange(props: PriceRangeProps) {
  const { legend, minLabel, maxLabel, value, onChange, error } = props;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-label font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={minLabel}
          inputMode="numeric"
          value={value.min}
          onChange={(event) => onChange({ ...value, min: digits(event.target.value) })}
        />
        <TextField
          label={maxLabel}
          inputMode="numeric"
          value={value.max}
          onChange={(event) => onChange({ ...value, max: digits(event.target.value) })}
        />
      </div>
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
