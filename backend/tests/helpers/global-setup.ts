import { execSync } from 'node:child_process';

/**
 * Runs once before the test suite: applies migrations to the dedicated test database.
 * Refuses to run against the development database so tests can never wipe real data.
 */
export default function setup(): void {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is not set. Copy backend/.env.example to backend/.env.');
  }
  if (testDatabaseUrl === process.env.DATABASE_URL_DEV) {
    throw new Error('TEST_DATABASE_URL must point to a different database than DATABASE_URL.');
  }
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdio: 'inherit',
  });
}
