import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['unit_tests/**/*.test.js'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['unit_tests/setup.js'],
    coverage: {
      provider: 'v8',
      enabled: true,
      include: [
        'src/layers/domain-rules/**/*.js',
        'src/layers/persistence-adapters/**/*.js',
      ],
      exclude: ['src/layers/persistence-adapters/seed-loader.js'],
      reportsDirectory: 'coverage/unit',
      reporter: ['text', 'text-summary', 'json', 'json-summary', 'lcov', 'html'],
      thresholds: {
        lines: 90,
        functions: 88,
        branches: 90,
        statements: 90,
      },
    },
  },
});
