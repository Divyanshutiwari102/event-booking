import { useEffect, type ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

/**
 * Renders children only when the user is authenticated (and the session
 * has finished loading). Unauthenticated users are navigated to /login with
 * a `returnTo` query param so they come back after signing in.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      navigate(
        `/login?returnTo=${encodeURIComponent(location.pathname)}`,
        { replace: true },
      );
    }
  }, [loading, user, navigate, location.pathname]);

  if (loading) return null;
  if (!user) return null;
  return children;
}
