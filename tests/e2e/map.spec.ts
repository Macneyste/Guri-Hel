import { answerForMap, expect, test } from './fixtures.js';

// The map service is replaced by an empty style. Real tiles are checked by hand.
test.use({ viewport: { width: 1280, height: 800 } });

test('the map asks for the visible area and "search this area" narrows the list', async ({
  page,
}) => {
  const areaAsked = page.waitForRequest((request) =>
    /properties\/map\?.*bbox=/.test(request.url()),
  );
  await page.goto('/?city=garoowe');
  await expect(page.getByRole('region', { name: 'Khariidadda hantida' })).toBeVisible();
  await areaAsked;
  for (const name of ['Soo dhowee', 'Fogee', 'Muuji goobtayda', 'Shaashad buuxda']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }

  // The list beside the map has one column, so long prices fit.
  const [first, second] = await Promise.all(
    [0, 1].map((index) => page.getByRole('article').nth(index).boundingBox()),
  );
  expect(second?.x).toBe(first?.x);

  await page.getByRole('button', { name: 'Ka raadi aaggan' }).click();
  await expect(page).toHaveURL(/bbox=/);
  await page.getByRole('button', { name: 'Ka saar aagga' }).click();
  await expect(page).not.toHaveURL(/bbox=/);
});

test('a press on a pin opens its property', async ({ page }) => {
  await page.route(/\/properties\/map\?/, (route) =>
    route.fulfill({
      json: {
        data: {
          pins: [
            {
              code: 'GH-000130',
              category: 'house',
              priceMinor: 43500,
              currency: 'USD',
              cadence: 'month',
              publicLocation: { type: 'Point', coordinates: [45.3182, 2.0469] },
              approximate: false,
            },
          ],
          clusters: [],
        },
        meta: { total: 1, mode: 'pins' },
      },
    }),
  );
  await page.goto('/');
  const canvas = page.locator('.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  // The pin sits in the middle of the first view. It is drawn, so there is no element to wait for.
  const preview = page.getByRole('region', { name: 'Hantida la doortay' });
  await expect(async () => {
    await canvas.click();
    await expect(preview).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(preview.getByRole('link')).toHaveText('Guri ku yaalla Hodan, Garoowe');
});

test('a map service that is down leaves the whole list and an honest message', async ({ page }) => {
  await answerForMap(page, 503);
  await page.goto('/');
  await expect(page.getByText('Khariidadda weli lama heli karo.')).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('the map opens on Mogadishu, and another city or the whole country is one choice away', async ({
  page,
}) => {
  const centerOf = async (action: () => Promise<unknown>, near: [number, number]) => {
    const asked = page.waitForRequest((request) => {
      const box = new URL(request.url()).searchParams.get('bbox')?.split(',').map(Number);
      if (!request.url().includes('/properties/map') || box?.length !== 4) return false;
      const [west = 0, south = 0, east = 0, north = 0] = box;
      return (
        Math.abs((west + east) / 2 - near[0]) < 0.1 && Math.abs((south + north) / 2 - near[1]) < 0.1
      );
    });
    await action();
    await asked;
  };
  const choose = async (name: RegExp) => {
    await page.getByRole('combobox', { name: 'Magaalo' }).click();
    await page.getByRole('option', { name }).click();
  };
  await centerOf(() => page.goto('/'), [45.3182, 2.0469]);
  await expect(page.getByRole('combobox', { name: 'Magaalo' })).toHaveValue(/^Muqdisho/);
  await centerOf(() => choose(/Garoowe/), [48.4845, 8.4054]);
  await expect(page).toHaveURL('/?city=garoowe');
  await centerOf(() => choose(/Soomaaliya oo dhan/), [46.2, 5.8]);
  await expect(page).toHaveURL('/?city=all');
});

test('a phone switches between the list and the map', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.getByRole('button', { name: 'Khariidad' }).click();
  await expect(page.getByRole('region', { name: 'Khariidadda hantida' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('button', { name: 'Liis' }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
});
