import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url(),
    // HS256 secrets shorter than the hash output are guessable offline from any issued token.
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(3600),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  })
  .refine((env) => env.NODE_ENV === 'test' || env.BCRYPT_ROUNDS >= 10, {
    path: ['BCRYPT_ROUNDS'],
    message: 'BCRYPT_ROUNDS must be at least 10 outside the test environment',
  });

export type Env = z.infer<typeof envSchema>;

/** Validates configuration once at startup so a bad deploy fails loudly instead of at first use. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
