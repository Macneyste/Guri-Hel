import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['gurihel-source'] },
  ssr: { resolve: { conditions: ['gurihel-source'] } },
  test: {
    include: ['{client,server,shared}/{src,test}/**/*.test.{ts,tsx}'],
  },
});
