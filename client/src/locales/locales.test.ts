import { ERROR_CODES } from '@gurihel/shared';
import { describe, expect, it } from 'vitest';
import en from './en.json' with { type: 'json' };
import so from './so.json' with { type: 'json' };

function entries(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, item]: [string, unknown]) =>
    typeof item === 'object' && item !== null
      ? entries(item, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(item)] as [string, string]],
  );
}
const variables = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

describe('translations', () => {
  const somali = new Map(entries(so));
  const english = new Map(entries(en));

  it('have the same keys in both languages', () => {
    expect([...somali.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('have no empty text and use the same variables', () => {
    for (const [key, text] of somali) {
      expect(text.trim(), key).not.toBe('');
      expect(english.get(key)?.trim(), key).not.toBe('');
      expect(variables(english.get(key) ?? ''), key).toEqual(variables(text));
    }
  });

  it('cover every error code the server can send', () => {
    expect(Object.keys(so.errors).sort()).toEqual([...ERROR_CODES].sort());
  });
});
