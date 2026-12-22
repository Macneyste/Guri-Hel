import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/ui-kit');
});

test('the combobox finds a city by another spelling, with the keyboard only', async ({ page }) => {
  const city = page.getByRole('combobox', { name: 'Magaalada' });
  await city.focus();
  await page.keyboard.type('mogad');
  const list = page.getByRole('listbox', { name: 'Magaalada' });
  await expect(list.getByRole('option')).toHaveText(['Muqdisho']);
  await page.keyboard.press('Enter');
  await expect(city).toHaveValue('Muqdisho');
  await expect(city).toHaveAttribute('aria-expanded', 'false');

  await city.fill('zzz');
  await expect(page.getByText('Wax u dhigma lama helin')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(city).toHaveValue('Muqdisho');
});

test('tabs move with the arrow keys', async ({ page }) => {
  await page.getByRole('tab', { name: 'Ku saabsan' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Naqshadda' })).toBeFocused();
  await expect(page.getByRole('tabpanel')).toHaveText('Naqshad lama soo gelin.');
});

test('the code field keeps six digits from pasted text', async ({ page }) => {
  const code = page.getByLabel('Koodhka xaqiijinta');
  await code.fill('123 456 789');
  await expect(code).toHaveValue('123456');
});

test('an error message stays until it is dismissed', async ({ page }) => {
  await page.clock.install();
  await page.getByRole('button', { name: 'Muuji farriin' }).click();
  await page.getByRole('button', { name: 'Muuji cilad' }).click();
  await expect(page.getByRole('button', { name: 'Xir farriinta' })).toHaveCount(2);
  await page.clock.runFor(7_000);
  await expect(page.getByRole('button', { name: 'Xir farriinta' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Xir farriinta' }).click();
  await expect(page.getByRole('button', { name: 'Xir farriinta' })).toHaveCount(0);
});

test('icons keep their full size inside icon buttons', async ({ page }) => {
  const icon = page.getByRole('button', { name: 'Kaydi', exact: true }).locator('svg');
  expect((await icon.boundingBox())?.width).toBe(20);
});

test('a loading button ignores clicks but keeps focus', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Waa la dirayaa' });
  await button.focus();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-disabled', 'true');
});
