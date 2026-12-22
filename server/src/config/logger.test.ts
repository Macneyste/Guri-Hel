import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';

function capture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  return { lines, logger: createLogger({ logLevel: 'info' }, stream) };
}

describe('logger', () => {
  it('redacts personal data and credentials at several depths', () => {
    const { lines, logger } = capture();
    logger.info({
      email: 'private-email',
      user: { phone: 'private-phone' },
      body: { user: { password: 'private-password' } },
    });
    expect(lines.join('')).not.toContain('private-');
  });

  it('keeps user text on one line', () => {
    const { lines, logger } = capture();
    logger.info({ note: 'first\n{"level":60,"msg":"forged"}' });
    expect(lines.join('').trimEnd().split('\n')).toHaveLength(1);
  });
});
