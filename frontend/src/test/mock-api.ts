import { vi } from 'vitest';

export interface MockRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}
type Reply = { status: number; body?: unknown };
type Route = Reply | ((request: MockRequest) => Reply | Promise<Reply>);

/**
 * Replaces fetch with a route table keyed by "METHOD /path". Unmatched requests answer 404,
 * so a test fails loudly if the UI calls an endpoint it did not expect.
 */
export function mockApi(routes: Record<string, Route>) {
  const requests: MockRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = new URL(input, 'http://localhost');
      const request: MockRequest = {
        method: init.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      };
      requests.push(request);
      const route = routes[`${request.method} ${request.path}`];
      const reply = typeof route === 'function' ? await route(request) : route;
      const { status, body } = reply ?? {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Not mocked' } },
      };
      return new Response(status === 204 ? null : JSON.stringify(body ?? {}), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return { requests };
}

export const apiError = (status: number, code: string, message: string, details?: unknown) => ({
  status,
  body: { error: { code, message, ...(details ? { details } : {}) } },
});
