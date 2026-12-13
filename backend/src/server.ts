import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';

const env = loadEnv();
const prisma = createPrismaClient(env.DATABASE_URL);
const server = createApp({ prisma }).listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(): void {
  server.close(() => void prisma.$disconnect());
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
