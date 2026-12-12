import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/**
 * Sign-in page. Posts { email, password } to /api/auth/login, stores the
 * returned session, and redirects to the event dashboard on success.
 * Backend failures ({ statusCode, message, error }) are shown inline.
 */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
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
      navigate('/');
    } catch (err: unknown) {
      setError(
        (err as { message?: string })?.message ?? 'Login failed. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <form
        data-testid="login-form"
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 bg-white p-8 rounded-xl shadow-sm border border-slate-200"
      >
        <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">Email</label>
          <input
            data-testid="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">Password</label>
          <input
            data-testid="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {error && (
          <p data-testid="login-error" className="text-sm text-red-600 bg-red-50 rounded-md p-3">
            {error}
          </p>
        )}

        <button
          data-testid="login-submit"
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-md bg-blue-600 text-white font-medium disabled:bg-slate-400 hover:!bg-blue-700"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="text-sm text-slate-600 text-center">
          New to Event Booking?{' '}
          <a href="/register" className="text-blue-600 hover:underline">
            Create an account
          </a>
        </p>
      </form>
    </div>
  );
}
