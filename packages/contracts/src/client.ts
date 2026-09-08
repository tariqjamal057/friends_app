import type { ApiError as ApiErrorShape } from './types/api';

/** Error thrown by the API client with a parsed RFC-7807 problem detail. */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly type: string;
  readonly errors?: Record<string, string[]>;

  constructor(problem: ApiErrorShape) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiClientError';
    this.status = problem.status;
    this.code = problem.code;
    this.type = problem.type;
    this.errors = problem.errors;
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  getAccessToken?: () => string | null;
  onUnauthorized?: () => void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

export class ApiClient {
  /** Public so apps can resolve API-served assets (e.g. /uploads/...). */
  readonly baseUrl: string;
  private readonly getAccessToken: () => string | null;
  private readonly onUnauthorized?: () => void;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '/api/v1').replace(/\/$/, '');
    this.getAccessToken = options.getAccessToken ?? (() => null);
    this.onUnauthorized = options.onUnauthorized;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, query, signal } = options;
    const url = new URL(`${this.baseUrl}${path}`, window.location.origin);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
      }
    }

    const token = this.getAccessToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(url.toString(), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      credentials: 'include',
    });

    if (res.status === 401 && this.onUnauthorized) {
      this.onUnauthorized();
    }

    const data = (await res.json().catch(() => null)) as
      | { data?: unknown; error?: ApiErrorShape }
      | null;

    if (!res.ok) {
      const problem: ApiErrorShape = data?.error ?? {
        type: 'about:blank',
        title: 'Request failed',
        status: res.status,
        code: 'UNKNOWN',
        detail: `Request failed with status ${res.status}`,
      };
      throw new ApiClientError(problem);
    }

    return (data?.data ?? data) as T;
  }

  get<T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) {
    return this.request<T>(path, { method: 'GET', query, signal });
  }

  post<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body });
  }

  patch<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PATCH', body });
  }

  put<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PUT', body });
  }

  delete<T>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}
