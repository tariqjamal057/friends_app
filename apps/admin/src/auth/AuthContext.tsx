import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { PublicUser } from '@friend-live/contracts';
import { authApi } from '../api/resources';
import { tokenStore } from '../api/client';

interface AuthContextValue {
  user: PublicUser | null;
  role: string | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  verifyLoginOtp: (identifier: string, otp: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

/** Raised when login requires the emailed OTP step (every login). */
export class LoginOtpRequiredError extends Error {
  constructor() {
    super('login-otp-required');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [role, setRole] = useState<string | null>(null);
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
        const admin = await authApi.adminMe();
        if (!cancelled) setRole(admin.role);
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
    const res = await authApi.login(identifier, password);
    if ('requiresOtp' in res) {
      throw new LoginOtpRequiredError();
    }
    const allowed = ['admin', 'moderator', 'support'];
    if (!allowed.includes(res.user.role)) {
      tokenStore.clear();
      throw new Error('This account does not have admin access.');
    }
    setUser(res.user);
    setRole(res.user.role);
  }, []);

  const verifyLoginOtp = useCallback(async (identifier: string, otp: string) => {
    const res = await authApi.verifyOtp({ identifier, otp, purpose: 'login' });
    const allowed = ['admin', 'moderator', 'support'];
    if (!allowed.includes(res.user.role)) {
      tokenStore.clear();
      throw new Error('This account does not have admin access.');
    }
    setUser(res.user);
    setRole(res.user.role);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setRole(null);
  }, []);

  const value = useMemo(
    () => ({ user, role, loading, login, verifyLoginOtp, logout }),
    [user, role, loading, login, verifyLoginOtp, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
