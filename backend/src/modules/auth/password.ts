import bcrypt from 'bcrypt';

/** Salted bcrypt hash; `rounds` is the cost factor (each +1 doubles the work). */
export function hashPassword(password: string, rounds: number): Promise<string> {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
