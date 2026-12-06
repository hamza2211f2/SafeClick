import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  resolve: {
    alias: {
      '@phosphor-icons/react': path.resolve(import.meta.dirname, './src/test/__mocks__/phosphor.js'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: true,
    pool: 'vmThreads',
    server: {
      deps: {
        inline: ['react-router'],
      },
    },
  },
});
