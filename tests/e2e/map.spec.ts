import { expect, test, type Page } from '@playwright/test';

// Mapbox is replaced by an empty style, so these tests need no real token and use no quota.
// They prove our side of the map. Real tiles are checked by hand with a real token.
test.use({ baseURL: 'http://localhost:5174', viewport: { width: 1280, height: 800 } });

async function answerForMapbox(page: Page, status = 200) {
  await page.route(/https:\/\/(api|events)\.mapbox\.com\//, (route) => {
    // An empty font file is valid. Labels are then blank, and pins still draw.
    if (route.request().url().includes('/fonts/v1/')) return route.fulfill({ status, body: '' });
    return route.fulfill({
      status,
      json: route.request().url().includes('/styles/v1/')
        ? {
            version: 8,
            sources: {},
            glyphs: 'mapbox://fonts/mapbox/{fontstack}/{range}.pbf',
            layers: [{ id: 'back', type: 'background', paint: { 'background-color': '#dde5dd' } }],
          }
        : {},
    });
  });
}

test('the map asks for the visible area and "search this area" narrows the list', async ({
  page,
}) => {
  await answerForMapbox(page);
  const areaAsked = page.waitForRequest((request) =>
    /properties\/map\?.*bbox=/.test(request.url()),
  );
  await page.goto('/?city=garoowe');
  await expect(page.getByRole('region', { name: 'Khariidadda hantida' })).toBeVisible();
  await areaAsked;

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
  await answerForMapbox(page);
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
              publicLocation: { type: 'Point', coordinates: [46.2, 5.8] },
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
  const canvas = page.locator('.mapboxgl-canvas');
  await expect(canvas).toBeVisible();
  // The pin sits in the middle of the first view. It is drawn, so there is no element to wait for.
  const preview = page.getByRole('region', { name: 'Hantida la doortay' });
  await expect(async () => {
    await canvas.click();
    await expect(preview).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(preview.getByRole('link')).toHaveText('Guri ku yaalla Hodan, Garoowe');
});

test('a refused token leaves the whole list and an honest message', async ({ page }) => {
  await answerForMapbox(page, 401);
  await page.goto('/');
  await expect(page.getByText('Khariidadda weli lama heli karo.')).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('a phone switches between the list and the map', async ({ page }) => {
  await answerForMapbox(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.getByRole('button', { name: 'Khariidad' }).click();
  await expect(page.getByRole('region', { name: 'Khariidadda hantida' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('button', { name: 'Liis' }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
});
