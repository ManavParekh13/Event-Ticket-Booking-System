import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads .env itself; load it when present (CI sets real env vars instead).
try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the process environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // `prisma generate` does not need a database, so a missing URL only fails commands that connect.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
