import { createHmac, randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

const MAIL = new URL('../../.local/mail/', import.meta.url);

/** The development server saves every email as a file. */
async function linkFor(email: string, page: string): Promise<string> {
  let link: string | undefined;
  await expect(async () => {
    for (const name of (await readdir(MAIL)).sort().reverse().slice(0, 30)) {
      const text = await readFile(new URL(name, MAIL), 'utf8');
      if (text.startsWith(`To: ${email}\n`)) link ??= RegExp(`/${page}#token=\\S+`).exec(text)?.[0];
    }
    expect(link).toBeTruthy();
  }).toPass({ timeout: 15_000 });
  return link ?? '';
}

function totp(secret: string, step: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = Array.from(secret, (c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((part) => parseInt(part, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const number = digest.readUInt32BE(digest.readUInt8(19) & 15) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, '0');
}
const step = () => Math.floor(Date.now() / 30_000);

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);
}

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Furaha sirta ah', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Gal akoonka' }).click();
}

test('a new owner registers, confirms the email, adds the second step and resets the password', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const email = `e2e-${randomBytes(6).toString('hex')}@example.test`;
  const password = 'shan geel oo cadcad';

  await page.goto('/account');
  await page.getByRole('link', { name: 'Samee akoon' }).click();
  await page.getByText('Milkiile', { exact: true }).click();
  await page.getByRole('button', { name: 'Samee akoon' }).click();
  await expect(page.getByLabel('Magacaaga oo buuxa')).toBeFocused();
  await expect(page.getByText('Geli email sax ah.')).toBeVisible();
  await page.getByLabel('Magacaaga oo buuxa').fill('Xaawo Cali');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Furaha sirta ah', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Samee akoon' }).click();
  await expect(page.getByRole('heading', { name: 'Eeg email-kaaga' })).toBeVisible();

  await page.goto(await linkFor(email, 'verify-email'));
  await expect(page).toHaveURL(/\/verify-email$/);
  await page.getByRole('button', { name: 'Xaqiiji email-ka' }).click();
  await page.getByRole('link', { name: 'Tag akoonka' }).click();

  await signIn(page, email, 'khalad khalad khalad');
  await expect(page.getByRole('alert')).toContainText('waa khalad');
  await signIn(page, email, password);
  await expect(page.getByRole('heading', { name: 'Xaawo Cali' })).toBeVisible();
  await expect(page.getByText('Milkiile')).toBeVisible();
  await expect(page.getByText('Qalabkan')).toBeVisible();

  await page.getByRole('button', { name: 'Shid tallaabada labaad' }).click();
  await expect(page.getByRole('img', { name: /QR/ })).toBeVisible();
  await expectAccessible(page);
  const secret = (await page.getByTestId('mfa-secret').textContent()) ?? '';
  const first = step();
  await page.getByLabel('Lixda god ee app-ka').fill(totp(secret, first));
  await page.getByRole('button', { name: 'Shid tallaabada labaad' }).click();
  await page.getByRole('button', { name: 'Waan kaydiyey' }).click();
  await expect(page.getByText('Tallaabada labaad way shidan tahay.')).toBeVisible();

  // The short access time ends and the page renews it without asking.
  await page.context().clearCookies({ name: 'gh_access' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Xaawo Cali' })).toBeVisible();

  await page.getByRole('button', { name: 'Ka bax', exact: true }).click();
  await signIn(page, email, password);
  await page.getByLabel('Koodhka').fill(totp(secret, first + 1));
  await page.getByRole('button', { name: 'Sii wad' }).click();
  await expect(page.getByRole('heading', { name: 'Xaawo Cali' })).toBeVisible();
  await page.getByRole('button', { name: 'Ka bax', exact: true }).click();

  await page.getByRole('link', { name: 'Ma illowday' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Ii soo dir link' }).click();
  await expect(page.getByRole('heading', { name: 'Eeg email-kaaga' })).toBeVisible();
  await page.goto(await linkFor(email, 'reset-password'));
  await page.getByLabel('Furaha sirta ah ee cusub').fill('toddoba libaax oo guduudan');
  await page.getByRole('button', { name: 'Kaydi' }).click();
  await expect(
    page.getByRole('heading', { name: 'Furaha sirta ah waa la beddelay' }),
  ).toBeVisible();

  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(stored).not.toContain(email);
  expect(stored).not.toMatch(/token|gh_/i);
});
