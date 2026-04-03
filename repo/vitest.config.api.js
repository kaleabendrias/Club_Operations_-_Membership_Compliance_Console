import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['api_tests/**/*.test.js'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['api_tests/setup.js'],
    coverage: {
      provider: 'v8',
      enabled: true,
      include: [
        'src/layers/application-services/**/*.js',
      ],
      reportsDirectory: 'coverage/api',
      reporter: ['text', 'text-summary', 'json', 'json-summary', 'lcov', 'html'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
    },
  },
});
