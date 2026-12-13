import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';

function jsonResponse(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setup(response: Response | Error, token: string | null = 'abc') {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  const onUnauthorized = vi.fn();
  const client = createApiClient({
    baseUrl: 'https://api.test',
    fetch: fetchMock,
    getToken: () => token,
    onUnauthorized,
  });
  return { client, fetchMock, onUnauthorized };
}

describe('api client', () => {
  it('sends JSON with the bearer token and returns the parsed body', async () => {
    const { client, fetchMock } = setup(jsonResponse(200, { ok: true }));

    const result = await client.request('/api/events/1/book', {
      method: 'POST',
      body: { tickets: 2 },
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/api/events/1/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer abc' },
      body: '{"tickets":2}',
    });
  });

  it('adds only non-empty query parameters', async () => {
    const { client, fetchMock } = setup(jsonResponse(200, {}));

    await client.request('/api/events/search', {
      query: { q: 'rock', venue: '', minPrice: undefined },
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.test/api/events/search?q=rock');
  });

  it('turns an API error body into an ApiError with code, message and field details', async () => {
    const { client } = setup(
      jsonResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The request is invalid.',
          details: [{ field: 'email', message: 'Enter a valid email address' }],
        },
      }),
    );

    const error = await client
      .request('/api/auth/register', { method: 'POST' })
      .catch((e: ApiError) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'The request is invalid.',
    });
    expect((error as ApiError).fieldErrors).toEqual({ email: 'Enter a valid email address' });
  });

  it('reports an unreachable server in plain words', async () => {
    const { client } = setup(new TypeError('Failed to fetch'));

    await expect(client.request('/api/events')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  });

  it('returns undefined for 204 No Content', async () => {
    const { client } = setup(new Response(null, { status: 204 }));

    expect(await client.request('/api/events/1', { method: 'DELETE' })).toBeUndefined();
  });

  it('signals an expired session when a signed-in request gets 401', async () => {
    const { client, onUnauthorized } = setup(
      jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'Your session has expired.' } }),
    );

    await expect(client.request('/api/bookings/me')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('does not treat a failed login (no token yet) as an expired session', async () => {
    const { client, onUnauthorized } = setup(
      jsonResponse(401, {
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      }),
      null,
    );

    await expect(client.request('/api/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
