import { TextField, type TextFieldProps } from './TextField';

interface OtpFieldProps extends Omit<TextFieldProps, 'value' | 'onChange' | 'type'> {
  value: string;
  onChange: (code: string) => void;
  length?: number;
}

/** One field instead of six boxes, so paste, autofill and screen readers all work. */
export function OtpField({ value, onChange, length = 6, ...rest }: OtpFieldProps) {
  return (
    <TextField
      {...rest}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, length))}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder={'0'.repeat(length)}
    />
  );
}
