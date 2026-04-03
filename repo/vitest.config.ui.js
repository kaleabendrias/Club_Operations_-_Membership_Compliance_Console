import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['ui_tests/**/*.test.js'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['ui_tests/setup.js'],
  },
});
