import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/**
 * Sign-in page (dark theme). Posts { email, password } to /api/auth/login,
 * stores the returned session, and redirects to `?returnTo=` (or /) on
 * success. Backend failures ({ statusCode, message, error }) are shown
 * inline.
 */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') ?? '/';
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.namedItem('email') as HTMLInputElement;
    const password = form.elements.namedItem('password') as HTMLInputElement;
    setError('');
    setSubmitting(true);
    try {
      await login(email.value, password.value);
      navigate(returnTo);
    } catch (err: unknown) {
      setError(
        (err as { message?: string })?.message ?? 'Login failed. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-evt-bg p-4">
      <form
        data-testid="login-form"
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 bg-slate-800 p-8 rounded-xl shadow-lg border border-evt-border"
      >
        <h2 className="text-2xl font-bold text-evt-text">Sign in</h2>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-evt-secondary">Email</label>
          <input
            data-testid="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="w-full rounded-md border border-slate-600 bg-slate-900 text-evt-text px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none placeholder-slate-500"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-evt-secondary">Password</label>
          <input
            data-testid="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            className="w-full rounded-md border border-slate-600 bg-slate-900 text-evt-text px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none placeholder-slate-500"
          />
        </div>

        {error && (
          <p
            data-testid="login-error"
            className="text-sm text-red-400 bg-red-900/30 border border-red-900/50 rounded-md p-3"
          >
            {error}
          </p>
        )}

        <button
          data-testid="login-submit"
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-md bg-blue-600 text-white font-medium disabled:bg-slate-700 hover:!bg-blue-700"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="text-xs text-evt-secondary text-center">
          New to Event Booking?{' '}
          <a href="/register" className="text-blue-400 hover:underline">
            Create an account
          </a>
        </p>
      </form>
    </div>
  );
}
