import type { RequestHandler } from 'express';
import type { AuthService } from './auth.service.js';

/** HTTP <-> service translation only; rules live in the service. */
export function createAuthController(auth: AuthService) {
  const register: RequestHandler = async (req, res) => {
    res.status(201).json({ user: await auth.register(req.body) });
  };

  const login: RequestHandler = async (req, res) => {
    res.json(await auth.login(req.body));
  };

  return { register, login };
}
