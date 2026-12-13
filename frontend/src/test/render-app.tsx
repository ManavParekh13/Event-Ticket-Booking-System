import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { User } from '../api/types';
import App from '../App';
import { AuthProvider, SESSION_KEY } from '../auth/AuthContext';

/** Renders the whole app at `path`, optionally already signed in as `user`. */
export function renderApp(path: string, { user }: { user?: User } = {}) {
  localStorage.clear();
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'test-token', user }));
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  return { ...view, user: userEvent.setup() };
}
