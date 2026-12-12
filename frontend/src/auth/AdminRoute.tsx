import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Renders children only for authenticated ADMIN users. Unauthenticated
 * users are navigated to /login; authenticated non-admins get nothing
 * (logged in but not permitted — a 403-style guard).
 */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
    }
  }, [loading, user, navigate]);

  if (loading) return null;
  if (!user) return null;
  if (user.role !== 'ADMIN') return null;
  return children;
}
