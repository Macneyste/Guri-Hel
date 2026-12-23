import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

async function open(page: Page, path: string, theme: string, language: string) {
  await page.addInitScript(
    ([savedTheme, savedLanguage]) => {
      localStorage.setItem('gurihel.theme', savedTheme ?? '');
      localStorage.setItem('gurihel.language', savedLanguage ?? '');
    },
    [theme, language],
  );
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);
}

for (const theme of ['light', 'dark']) {
  for (const path of [
    '/',
    '/account',
    '/register',
    '/forgot-password',
    '/more',
    '/ui-kit',
    '/missing',
  ]) {
    test(`${path} has no accessibility violations in ${theme}`, async ({ page }) => {
      await open(page, path, theme, 'so');
      await expectAccessible(page);
    });
  }

  test(`an open dialog has no accessibility violations in ${theme}`, async ({ page }) => {
    await open(page, '/ui-kit', theme, 'so');
    await page.getByRole('button', { name: 'Fur daaqad' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page);
  });
}

for (const width of [360, 390, 768, 1280, 1440]) {
  test(`pages fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/more', '/ui-kit']) {
      await open(page, path, 'light', 'so');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBe(0);
    }
  });
}

test('language and theme change at once and survive a reload', async ({ page }) => {
  await page.goto('/more');
  await page.getByText('English').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  await page.getByRole('switch', { name: 'Use dark mode' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a dialog opens from the keyboard, closes with Escape and returns focus', async ({ page }) => {
  await page.goto('/ui-kit');
  const opener = page.getByRole('button', { name: 'Fur daaqad' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();
});
