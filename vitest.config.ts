import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['gurihel-source'] },
  ssr: { resolve: { conditions: ['gurihel-source'] } },
  test: {
    // Database tests build indexes and hash passwords, which is slow on a busy computer.
    testTimeout: 20_000,
    hookTimeout: 60_000,
    include: ['{client,server,shared}/{src,test}/**/*.test.{ts,tsx}'],
  },
});
