import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/**
 * Sign-up page (EVENTIFY dark theme). Posts { name, email, password } to
 * /api/auth/register (role is never accepted — new users are always USER)
 * and redirects to /login on success. Backend failures
 * ({ statusCode, message, error }) are shown inline.
 */
export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.namedItem('name') as HTMLInputElement;
    const email = form.elements.namedItem('email') as HTMLInputElement;
    const password = form.elements.namedItem('password') as HTMLInputElement;
    setError('');
    setSubmitting(true);
    try {
      await register(name.value, email.value, password.value);
      navigate('/login');
    } catch (err: unknown) {
      setError(
        (err as { message?: string })?.message ?? 'Registration failed. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-evt-bg p-4">
      <form
        data-testid="register-form"
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 bg-evt-surface border border-evt-border rounded-card shadow-card p-8"
      >
        <h2 className="text-2xl font-bold text-evt-text">Create an account</h2>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-evt-secondary">Name</label>
          <input
            data-testid="register-name"
            name="name"
            autoComplete="name"
            required
            className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text placeholder-evt-muted px-3 py-2 focus:ring-2 focus:ring-evt-primary focus:border-evt-primary outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-evt-secondary">Email</label>
          <input
            data-testid="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text placeholder-evt-muted px-3 py-2 focus:ring-2 focus:ring-evt-primary focus:border-evt-primary outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-evt-secondary">Password</label>
          <input
            data-testid="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text placeholder-evt-muted px-3 py-2 focus:ring-2 focus:ring-evt-primary focus:border-evt-primary outline-none"
          />
        </div>

        {error && (
          <p
            data-testid="register-error"
            className="text-sm text-red-400 bg-red-900/30 border border-red-900/50 rounded-md p-3"
          >
            {error}
          </p>
        )}

        <button
          data-testid="register-submit"
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-md font-medium text-white transition-colors shadow-lg disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </button>

        <p className="text-xs text-evt-secondary text-center">
          Already have an account?{' '}
          <a
            href="/login"
            className="text-evt-accent hover:text-evt-text underline underline-offset-2 transition-colors"
          >
            Sign in
          </a>
        </p>
      </form>
    </div>
  );
}
