import { ApiClient } from '@friend-live/contracts/client';

const ACCESS_TOKEN_KEY = 'fl.access';
const REFRESH_TOKEN_KEY = 'fl.refresh';

export const tokenStore = {
  getAccess(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefresh(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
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
  onUnauthorized: () => {
    tokenStore.clear();
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
  },
});
