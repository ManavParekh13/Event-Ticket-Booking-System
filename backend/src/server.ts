import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';
import { systemClock } from './lib/clock.js';

const env = loadEnv();
const prisma = createPrismaClient(env.DATABASE_URL);
const app = createApp({
  prisma,
  clock: systemClock,
  auth: {
    jwtSecret: env.JWT_SECRET,
    jwtExpiresInSeconds: env.JWT_EXPIRES_IN_SECONDS,
    bcryptRounds: env.BCRYPT_ROUNDS,
    attemptsPerWindow: 20,
  },
  trustProxy: env.TRUST_PROXY,
  corsOrigins: env.CORS_ORIGINS,
});
const server = app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(): void {
  server.close(() => void prisma.$disconnect());
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
