import type { PrismaClient } from '../../src/db/prisma.js';
import type { Role } from '../../src/generated/prisma/enums.js';
import { systemClock } from '../../src/lib/clock.js';
import { createTokenService } from '../../src/modules/auth/token.js';
import { testAuthConfig } from './app.js';
import { createUser } from './fixtures.js';

const tokens = createTokenService({
  secret: testAuthConfig.jwtSecret,
  expiresInSeconds: testAuthConfig.jwtExpiresInSeconds,
  clock: systemClock,
});

/** Creates a user with the role and returns them with a ready-to-use Authorization header. */
export async function signedInAs(
  prisma: PrismaClient,
  role: Role,
  email = `${role.toLowerCase()}@example.com`,
) {
  const user = await createUser(prisma, { email, role });
  return { user, authorization: `Bearer ${tokens.issue(user)}` };
}
