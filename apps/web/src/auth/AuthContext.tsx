import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SelfProfile } from '@friend-live/contracts';
import { authApi } from '../api/auth';
import { tokenStore } from '../api/client';

interface AuthContextValue {
  user: SelfProfile | null;
  loading: boolean;
  setUser: (u: SelfProfile | null) => void;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

export class TwoFactorRequiredError extends Error {
  constructor(public challengeToken: string) {
    super('two-factor-required');
  }
}

/** Raised when login requires the emailed OTP step (every login). */
export class LoginOtpRequiredError extends Error {
  constructor() {
    super('login-otp-required');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SelfProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tokenStore.getAccess()) {
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (!cancelled) setUser(me);
      } catch {
        tokenStore.clear();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await authApi.login({ identifier, password });
    if ('twoFactorRequired' in res) {
      throw new TwoFactorRequiredError(res.challengeToken);
    }
    if ('requiresOtp' in res) {
      throw new LoginOtpRequiredError();
    }
    setUser(res.user as SelfProfile);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    const res = await authApi.refresh();
    setUser(res.user as SelfProfile);
  }, []);

  const value = useMemo(
    () => ({ user, loading, setUser, login, logout, refresh }),
    [user, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
