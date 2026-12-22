import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures.js';

// These tests need the demo data from "npm run seed".

test('a guest finds GH-000130 through Garoowe, Kiro and Guri, and comes back to the same search', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Magaalo' }).fill('garowe');
  await page.getByRole('option', { name: /Garoowe/ }).click();
  await page.getByText('Kiro', { exact: true }).first().click();
  await page
    .getByRole('group', { name: 'Nooca hantida' })
    .getByRole('button', { name: 'Guri', exact: true })
    .click();
  await expect(page).toHaveURL('/?city=garoowe&transaction=rent&type=house');

  const card = page.getByRole('article').filter({ hasText: '$435/bil' });
  await card.getByRole('link', { name: 'Guri ku yaalla Hodan, Garoowe' }).click();
  await expect(page).toHaveURL(/\/property\/GH-000130-/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guri ku yaalla Hodan, Garoowe');
  for (const fact of ['400 m²', '4 qol jiif', '1 qol fadhi', '2 musqulood', '1 jiko']) {
    await expect(page.getByText(fact, { exact: true })).toBeVisible();
  }

  await page.reload();
  await expect(page.getByText('GH-000130')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/?city=garoowe&transaction=rent&type=house');
  await expect(card).toBeVisible();
});

test('the shown total equals the number of cards after loading everything', async ({ page }) => {
  await page.goto('/?transaction=rent');
  const status = page.getByRole('region', { name: 'Natiijooyinka' }).getByRole('status').first();
  await expect(status).toHaveText(/^\d+ hanti$/);
  const total = Number.parseInt((await status.textContent()) ?? '', 10);
  const more = page.getByRole('button', { name: 'Soo rar kuwo kale' });
  while (await more.isVisible()) {
    const before = await page.getByRole('article').count();
    await more.click();
    await expect.poll(() => page.getByRole('article').count()).toBeGreaterThan(before);
  }
  await expect(page.getByRole('article')).toHaveCount(total);
});

test('the filter dialog limits the price and shows how many filters are active', async ({
  page,
}) => {
  await page.goto('/?transaction=rent');
  await page.getByRole('button', { name: 'Shaandhaynta' }).click();
  const dialog = page.getByRole('dialog');
  const price = dialog.getByRole('group', { name: 'Qiimaha ($)' });
  await price.getByLabel('Ugu yar').fill('500');
  await price.getByLabel('Ugu badan').fill('100');
  await dialog.getByRole('button', { name: 'Muuji natiijada' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();

  await price.getByLabel('Ugu yar').fill('');
  await dialog.getByRole('button', { name: 'Muuji natiijada' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/?transaction=rent&maxPrice=100');
  await expect(page.getByRole('button', { name: 'Shaandhaynta (1)' })).toBeVisible();
  // Old results stay on screen, marked busy, until the new ones arrive.
  await expect(page.locator('ul[aria-busy=false]')).toBeVisible();
  for (const text of await page.getByRole('article').allTextContents()) {
    expect(Number(/\$([\d,.]+)\/bil/.exec(text)?.[1]?.replace(',', ''))).toBeLessThanOrEqual(100);
  }
});

test('words and floor area narrow the list', async ({ page }) => {
  await page.goto('/?city=garoowe');
  await page.getByRole('button', { name: 'Shaandhaynta' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Erayo').fill(' guri hodan garoowe ');
  await dialog.getByRole('group', { name: 'Cabbirka (m²)' }).getByLabel('Ugu yar').fill('400');
  await dialog.getByRole('button', { name: 'Muuji natiijada' }).click();
  await expect(page).toHaveURL('/?city=garoowe&minArea=400&q=guri+hodan+garoowe');
  await expect(page.getByRole('button', { name: 'Shaandhaynta (2)' })).toBeVisible();
  await expect(page.locator('ul[aria-busy=false]')).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: '$435/bil' })).toBeVisible();
});

test('a search without results offers a way out', async ({ page }) => {
  await page.goto('/?transaction=rent&maxPrice=1');
  await expect(page.getByText('Hanti lama helin')).toBeVisible();
  await page.getByRole('button', { name: 'Ka saar xulashada' }).last().click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('a slow answer to an old search never replaces the newer one', async ({ page }) => {
  await page.route(/\/api\/v1\/properties\?.*type=land/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue().catch(() => undefined);
  });
  await page.goto('/');
  const types = page.getByRole('group', { name: 'Nooca hantida' });
  await types.getByRole('button', { name: 'Dhul' }).click();
  await types.getByRole('button', { name: 'Xafiis' }).click();
  await expect(page.getByRole('article').first()).toContainText('Xafiis');
  await page.waitForTimeout(2_000);
  await expect(page.getByRole('article').first()).toContainText('Xafiis');
});

test('a failed request explains itself and can be retried', async ({ page }) => {
  let broken = true;
  await page.route(/\/api\/v1\/properties(\?|$)/, (route) =>
    broken
      ? route.fulfill({
          status: 429,
          json: { error: { code: 'RATE_LIMITED', message: 'x' }, requestId: 'x' },
        })
      : route.continue(),
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Isku dayo badan');
  broken = false;
  await page.getByRole('button', { name: 'Isku day mar kale' }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('two presses in the same moment keep both choices', async ({ page }) => {
  await page.goto('/');
  const house = page.getByRole('button', { name: 'Guri', exact: true });
  await expect(house).toBeVisible();
  await page.evaluate(() => {
    document.querySelector<HTMLInputElement>('input[type=radio][value=rent]')?.click();
    [...document.querySelectorAll('button')].find((item) => item.textContent === 'Guri')?.click();
  });
  await expect(page).toHaveURL('/?transaction=rent&type=house');
});

test('a phone shows the number of results and the first one without scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/?city=garoowe&transaction=rent');
  await expect(page.getByRole('article').first()).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('a listing that is not public shows a clear page', async ({ page }) => {
  await page.goto('/property/GH-999999-guri');
  await expect(page.getByText('Hantidan hadda lama heli karo.')).toBeVisible();
});

for (const theme of ['light', 'dark']) {
  test(`results, filters and details are accessible in ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('gurihel.theme', value), theme);
    const scan = async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations).toEqual([]);
    };
    await page.goto('/?city=garoowe&transaction=rent');
    await expect(page.getByRole('article').first()).toBeVisible();
    await scan();
    await page.getByRole('button', { name: 'Shaandhaynta' }).click();
    await scan();
    await page.goto('/property/GH-000130-guri');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await scan();
  });
}
