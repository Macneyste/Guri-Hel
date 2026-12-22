import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173' },
  webServer: [
    {
      command: 'npm run dev',
      url: 'http://localhost:5173/api/v1/health/ready',
      reuseExistingServer: !process.env.CI,
    },
    {
      // The same client with a map token that is not real. map.spec.ts answers for Mapbox.
      command: 'npm run dev -w client -- --port 5174',
      url: 'http://localhost:5174',
      env: {
        VITE_MAPBOX_PUBLIC_TOKEN: 'pk.test',
        CLIENT_CACHE_DIR: '../node_modules/.vite-map-test',
      },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
