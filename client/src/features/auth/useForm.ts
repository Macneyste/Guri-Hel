import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { ApiError, errorCode } from '../../lib/http';

type FieldName = 'name' | 'email' | 'password' | 'currentPassword' | 'code' | 'token' | 'role';

/** Checks a form with the shared schema, sends it once and keeps what went wrong. */
export function useForm<Schema extends z.ZodType>(
  schema: Schema,
  send: (value: z.output<Schema>) => Promise<unknown>,
  extra: Record<string, string> = {},
) {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(form: HTMLFormElement) {
    const value = schema.safeParse({ ...Object.fromEntries(new FormData(form)), ...extra });
    setFailure(undefined);
    if (!value.success) {
      const names = value.error.issues.map((issue) => String(issue.path[0]));
      setInvalid(new Set(names));
      const first = names.map((name) => form.elements.namedItem(name)).find(Boolean);
      if (first instanceof HTMLElement) first.focus();
      return;
    }
    setInvalid(new Set());
    setPending(true);
    try {
      await send(value.data);
    } catch (error) {
      const message = t(`errors.${errorCode(error)}`);
      const seconds = error instanceof ApiError ? error.retryAfter : undefined;
      setFailure(seconds ? `${message} ${t('auth.wait', { seconds })}` : message);
    } finally {
      setPending(false);
    }
  }

  return {
    pending,
    failure,
    fieldError: (name: Exclude<FieldName, 'token' | 'role'>) =>
      invalid.has(name) ? t(`auth.invalid.${name}`) : undefined,
    onSubmit(event: SubmitEvent<HTMLFormElement>) {
      event.preventDefault();
      if (!pending) void submit(event.currentTarget);
    },
  };
}
