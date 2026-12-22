import { test as base, type Page } from '@playwright/test';

/** Answers for the map service with an empty style, so tests never depend on its server. */
export async function answerForMap(page: Page, status = 200) {
  await page.route('https://tiles.openfreemap.org/**', (route) => {
    // An empty font file is valid. Labels are then blank, and pins still draw.
    if (route.request().url().includes('/fonts/')) return route.fulfill({ status, body: '' });
    return route.fulfill({
      status,
      json: {
        version: 8,
        sources: {},
        glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
        layers: [{ id: 'back', type: 'background', paint: { 'background-color': '#dde5dd' } }],
      },
    });
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await answerForMap(page);
    await use(page);
  },
});
export { expect } from '@playwright/test';
