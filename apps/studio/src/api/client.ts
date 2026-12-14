import { ApiClient } from '@friend-live/contracts/client';
import { authApi } from './resources';

const ACCESS_TOKEN_KEY = 'fl-studio.access';
const REFRESH_TOKEN_KEY = 'fl-studio.refresh';

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export const api = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE ?? '/api/v1',
  getAccessToken: () => tokenStore.getAccess(),
  getRefreshToken: () => tokenStore.getRefresh(),
  setTokens: (access, refresh) => tokenStore.set(access, refresh),
  refreshAccessToken: async () => {
    const res = await authApi.refresh();
    return { accessToken: res.accessToken, refreshToken: res.refreshToken };
  },
  onUnauthorized: () => {
    tokenStore.clear();
    if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
  },
});

/** Resolve a stored media path (e.g. /uploads/x.jpg) against the API origin. */
export function mediaUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const base = api.baseUrl.replace(/\/api\/v1$/, '');
  return `${base}${path}`;
}

export async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${api.baseUrl}/uploads`, {
    method: 'POST',
    headers: tokenStore.getAccess() ? { Authorization: `Bearer ${tokenStore.getAccess()}` } : undefined,
    body: form,
  });
  const payload = (await res.json().catch(() => null)) as { data?: { url?: string }; error?: { detail?: string } } | null;
  if (!res.ok || !payload?.data?.url) {
    throw new Error(payload?.error?.detail ?? 'Upload failed');
  }
  return payload.data.url;
}
