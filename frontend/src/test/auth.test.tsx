import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SESSION_KEY } from '../auth/AuthContext';
import { ada, makeEvent } from './fixtures';
import { apiError, mockApi } from './mock-api';
import { renderApp } from './render-app';

describe('signing in', () => {
  it('sends a signed-out visitor to the login page', async () => {
    mockApi({});
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('logs in, remembers the session and shows the upcoming events', async () => {
    const { requests } = mockApi({
      'POST /api/auth/login': { status: 200, body: { token: 'jwt', user: ada } },
      'GET /api/events': { status: 200, body: { events: [makeEvent()] } },
    });
    const { user } = renderApp('/login');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(requests[0]?.body).toEqual({ email: 'ada@example.com', password: 'correct horse' });
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ token: 'jwt', user: ada });
  });

  it("shows the server's message when the credentials are wrong", async () => {
    mockApi({
      'POST /api/auth/login': apiError(
        401,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect.',
      ),
    });
    const { user } = renderApp('/login');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
  });

  it('logs out and forgets the session', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [] } } });
    const { user } = renderApp('/', { user: ada });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('returns to the login page with an explanation when the session expires', async () => {
    mockApi({
      'GET /api/events': apiError(
        401,
        'TOKEN_EXPIRED',
        'Your session has expired. Please log in again.',
      ),
    });
    renderApp('/', { user: ada });

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session has expired. Please log in again.',
    );
  });
});

describe('registering', () => {
  it("shows the server's validation messages under the matching fields", async () => {
    mockApi({
      'POST /api/auth/register': apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'email', message: 'Enter a valid email address' },
        { field: 'password', message: 'Password must be at least 8 characters' },
      ]),
    });
    const { user } = renderApp('/register');

    await user.type(screen.getByLabelText('Name'), 'Ada');
    await user.type(screen.getByLabelText('Email'), 'ada');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address',
    );
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Password must be at least 8 characters',
    );
  });

  it('creates the account, signs the new user in and shows the events', async () => {
    const { requests } = mockApi({
      'POST /api/auth/register': { status: 201, body: { user: ada } },
      'POST /api/auth/login': { status: 200, body: { token: 'jwt', user: ada } },
      'GET /api/events': { status: 200, body: { events: [makeEvent()] } },
    });
    const { user } = renderApp('/register');

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /api/auth/register',
      'POST /api/auth/login',
      'GET /api/events',
    ]);
  });
});
