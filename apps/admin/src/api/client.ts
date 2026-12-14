import { ApiClient } from '@friend-live/contracts/client';
import { authApi } from './resources';

const ACCESS_TOKEN_KEY = 'fl-admin.access';
const REFRESH_TOKEN_KEY = 'fl-admin.refresh';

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

/** Resolve an API-served file path (e.g. /uploads/id.png) to a full URL. */
export function apiFileUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const base = api.baseUrl.replace(/\/api\/v1$/, '');
  return `${base}${path}`;
}
