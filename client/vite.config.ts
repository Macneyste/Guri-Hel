import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

const api = 'http://127.0.0.1:5000';

export default defineConfig({
  envDir: '..',
  plugins: [react()],
  resolve: { conditions: ['gurihel-source', ...defaultClientConditions] },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
  },
  build: { sourcemap: false },
});
