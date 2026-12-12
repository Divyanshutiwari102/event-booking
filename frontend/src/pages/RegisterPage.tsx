import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/**
 * Sign-up page. Posts { name, email, password } to /api/auth/register (role
 * is never accepted — new users are always USER) and redirects to /login on
 * success. Backend failures ({ statusCode, message, error }) are shown inline.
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
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <form
        data-testid="register-form"
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 bg-white p-8 rounded-xl shadow-sm border border-slate-200"
      >
        <h2 className="text-2xl font-bold text-slate-900">Create an account</h2>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">Name</label>
          <input
            data-testid="register-name"
            name="name"
            autoComplete="name"
            required
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">Email</label>
          <input
            data-testid="register-email"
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
            data-testid="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
        </div>

        {error && (
          <p data-testid="register-error" className="text-sm text-red-600 bg-red-50 rounded-md p-3">
            {error}
          </p>
        )}

        <button
          data-testid="register-submit"
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-md bg-blue-600 text-white font-medium disabled:bg-slate-400 hover:!bg-blue-700"
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </button>

        <p className="text-sm text-slate-600 text-center">
          Already have an account?{' '}
          <a href="/login" className="text-blue-600 hover:underline">
            Sign in
          </a>
        </p>
      </form>
    </div>
  );
}
