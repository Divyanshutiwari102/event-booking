import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import client, { setAuthToken, setOnUnauthorized } from '../api/client';

export interface User {
  id: string;
  email: string;
  name: string | null;
  role: string;
}

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Hook that throws a clear error when used outside an AuthProvider. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

const TOKEN_KEY = 'event_booking_token';
const USER_KEY = 'event_booking_user';

/**
 * Provides the current auth session. The token and user are persisted to
 * localStorage (wrapped in try/catch so a missing/quota-exceeded
 * localStorage degrades gracefully to an in-memory-only session), and the
 * API client is wired up so a 401 logs the user out automatically.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await client.post<{ access_token: string; user: User }>(
      '/auth/login',
      { email, password },
    );
    try {
      localStorage.setItem(TOKEN_KEY, data.access_token);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    } catch {
      // localStorage unavailable — continue with an in-memory-only session.
    }
    setAuthToken(data.access_token);
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await client.post<User>('/auth/register', { name, email, password });
    },
    [],
  );

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // localStorage unavailable — ignore.
    }
    setAuthToken(null);
    setUser(null);
    // A 401 (e.g. the token's user was deleted) logs the user out; send
    // them to the login page so they can sign in again.
    navigate('/login');
  }, [navigate]);

  // Restore the session from localStorage on first mount, and wire up the
  // API client so a 401 logs the user out.
  useEffect(() => {
    let token: string | null = null;
    let stored: User | null = null;
    try {
      token = localStorage.getItem(TOKEN_KEY);
      const raw = localStorage.getItem(USER_KEY);
      stored = raw ? (JSON.parse(raw) as User) : null;
    } catch {
      // localStorage unavailable or corrupt — treat as not authenticated.
    }
    setAuthToken(token);
    setUser(stored);
    setLoading(false);
    setOnUnauthorized(() => {
      logout();
    });
  }, [logout]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
