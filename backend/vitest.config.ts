import { defineConfig } from 'vitest/config';

try {
  process.loadEnvFile('.env');
} catch {
  // no .env file: CI provides the variables directly
}

// Keep the developer's DATABASE_URL so global setup can refuse to test against it.
process.env.DATABASE_URL_DEV = process.env.DATABASE_URL;

export default defineConfig({
  test: {
    environment: 'node',
    // Integration test files share one PostgreSQL database, so run files one at a time.
    fileParallelism: false,
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Code under test reads DATABASE_URL; point it at the test database.
    env: { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL ?? '' },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/server.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
