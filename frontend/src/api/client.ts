/** Error from the API (or the network), carrying the server's code and per-field messages. */
export class ApiError extends Error {
  readonly fieldErrors: Record<string, string>;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    details: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.fieldErrors = Object.fromEntries(details.map((d) => [d.field, d.message]));
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
}

export interface ApiClientOptions {
  baseUrl: string;
  fetch: typeof fetch;
  getToken: () => string | null;
  /** Called when a signed-in request is rejected with 401 (expired or invalid session). */
  onUnauthorized: () => void;
}

export function createApiClient({ baseUrl, fetch, getToken, onUnauthorized }: ApiClientOptions) {
  async function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const url = `${baseUrl}${path}${params.size ? `?${params}` : ''}`;

    const token = getToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      });
    } catch {
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        'Cannot reach the server. Check your connection and try again.',
      );
    }

    if (response.status === 204) return undefined as T;
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 && token) onUnauthorized();
      const error = payload?.error;
      throw new ApiError(
        response.status,
        error?.code ?? 'UNKNOWN_ERROR',
        error?.message ?? 'Something went wrong. Please try again.',
        error?.details,
      );
    }
    return payload as T;
  }

  return { request };
}

export type ApiClient = ReturnType<typeof createApiClient>;
