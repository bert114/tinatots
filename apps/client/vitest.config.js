import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import memeCatalog from './public/memes/manifest.json';

export default defineConfig({
  define: { __MEME_CATALOG__: JSON.stringify(memeCatalog) },
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    testTimeout: 15_000,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
});
