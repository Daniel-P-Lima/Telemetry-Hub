import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// In development the browser calls /api on the Vite server, and Vite forwards
// it to the API without the prefix: /api/devices → localhost:3000/devices.
// Same origin for the browser, so the API needs no CORS. In production the
// reverse proxy (Caddy) does the same.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [vue()],
  build: {
    // The chart chunk is ECharts itself (about 180 kB gzipped), already
    // split from the main bundle and loaded on demand (App.vue).
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    include: ['src/**/*.spec.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/main.ts', 'src/**/*.spec.ts'],
    },
  },
});
