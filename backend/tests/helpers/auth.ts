import type { PrismaClient } from '../../src/db/prisma.js';
import type { Role } from '../../src/generated/prisma/enums.js';
import { systemClock, type Clock } from '../../src/lib/clock.js';
import { createTokenService } from '../../src/modules/auth/token.js';
import { testAuthConfig } from './app.js';
import { createUser } from './fixtures.js';

/**
 * Creates a user with the role and returns them with a ready-to-use Authorization header.
 * Pass the same clock as the app under test, or the token may look expired to it.
 */
export async function signedInAs(
  prisma: PrismaClient,
  role: Role,
  {
    clock = systemClock,
    email = `${role.toLowerCase()}@example.com`,
  }: { clock?: Clock; email?: string } = {},
) {
  const tokens = createTokenService({
    secret: testAuthConfig.jwtSecret,
    expiresInSeconds: testAuthConfig.jwtExpiresInSeconds,
    clock,
  });
  const user = await createUser(prisma, { email, role });
  return { user, authorization: `Bearer ${tokens.issue(user)}` };
}
