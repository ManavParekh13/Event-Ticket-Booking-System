import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createApiClient } from '../api/client';
import { createEndpoints, type Api } from '../api/endpoints';
import type { User } from '../api/types';

export const SESSION_KEY = 'etb.session';

interface Session {
  token: string;
  user: User;
}

function readSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return session?.token && session?.user ? session : null;
  } catch {
    return null;
  }
}

interface AuthValue {
  user: User | null;
  api: Api;
  login(email: string, password: string): Promise<void>;
  logout(): void;
  /** Why the user was signed out (e.g. expired session), shown on the login page. */
  notice: string | null;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Owns the session (token + user, kept in localStorage) and the API client. The token is
 * only a key for the API: the server re-checks it, and the role, on every request.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);
  const [notice, setNotice] = useState<string | null>(null);

  const endSession = useCallback((message: string | null) => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setNotice(message);
  }, []);

  const api = useMemo(
    () =>
      createEndpoints(
        createApiClient({
          baseUrl: import.meta.env.VITE_API_URL ?? '',
          fetch: (input, init) => globalThis.fetch(input, init),
          getToken: () => readSession()?.token ?? null,
          onUnauthorized: () => endSession('Your session has expired. Please log in again.'),
        }),
      ),
    [endSession],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const next = await api.login({ email, password });
      localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setNotice(null);
      setSession(next);
    },
    [api],
  );

  const value = useMemo<AuthValue>(
    () => ({ user: session?.user ?? null, api, login, logout: () => endSession(null), notice }),
    [session, api, login, endSession, notice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
