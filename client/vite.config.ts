import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';

const api = 'http://127.0.0.1:5000';

/** NODE_ENV=development in .env would silently ship development code, so stop instead. */
const requireProductionBuild: Plugin = {
  name: 'require-production-build',
  configResolved(config) {
    if (config.command === 'build' && !config.isProduction) {
      throw new Error('Remove NODE_ENV from .env: the client must be built for production.');
    }
  },
};

export default defineConfig({
  envDir: '..',
  // The browser tests run a second server, which must not share the first one's cache.
  ...(process.env.CLIENT_CACHE_DIR && { cacheDir: process.env.CLIENT_CACHE_DIR }),
  plugins: [react(), tailwindcss(), requireProductionBuild],
  resolve: { conditions: ['gurihel-source', ...defaultClientConditions] },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
  },
  build: { sourcemap: false },
});
