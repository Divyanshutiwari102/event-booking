import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { ProtectedRoute } from './ProtectedRoute';
import { AdminRoute } from './AdminRoute';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

function renderWithRouter(ui: React.ReactNode, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}

const userFixture = { id: 'u1', email: 'a@b.com', name: 'A', role: 'USER' as const };
const adminFixture = { ...userFixture, role: 'ADMIN' as const, email: 'ad@b.com' };

// Reset mocks and localStorage before every test so no session leaks into
// the route-guard redirect tests (they assert an unauthenticated state).
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('AuthContext', () => {
  it('login stores token + user in localStorage and sets the client token', async () => {
    const tok = 'tok-123';
    (client.post as any).mockResolvedValueOnce({ data: { access_token: tok, user: userFixture } });

    const Harness = () => {
      const { login, user } = useAuth();
      return (
        <div>
          <button data-testid="login-btn" onClick={() => login('a@b.com', 'pw')}>login</button>
          <span data-testid="user">{user?.email ?? 'none'}</span>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('a@b.com'));

    expect(setAuthToken).toHaveBeenCalledWith(tok);
    expect(localStorage.getItem('event_booking_token')).toBe(tok);
    expect(JSON.parse(localStorage.getItem('event_booking_user')!)).toEqual(userFixture);
    expect(client.post).toHaveBeenCalledWith('/auth/login', { email: 'a@b.com', password: 'pw' });
  });

  it('login rejects with the backend {statusCode, message, error} shape', async () => {
    const err = { statusCode: 401, message: 'Invalid credentials', error: 'UnauthorizedException' };
    (client.post as any).mockRejectedValueOnce(err);

    const Harness = () => {
      const { login } = useAuth();
      const [error, setError] = useState<unknown>(null);
      return (
        <div>
          <button
            data-testid="login-btn"
            onClick={async () => {
              try {
                await login('a@b.com', 'pw');
              } catch (e) {
                setError(e);
              }
            }}
          >
            login
          </button>
          <span data-testid="error">{error ? JSON.stringify(error) : ''}</span>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('error')).toHaveTextContent(
        JSON.stringify(err),
      ),
    );

    // Also assert the raw object shape is what AuthContext propagates.
    expect(JSON.parse(screen.getByTestId('error').textContent!)).toEqual(err);
    expect(localStorage.getItem('event_booking_token')).toBeNull();
  });

  it('logout clears localStorage and the client token', async () => {
    (client.post as any).mockResolvedValueOnce({ data: { access_token: 'tok', user: userFixture } });

    const Harness = () => {
      const { login, logout, user } = useAuth();
      return (
        <div>
          <button data-testid="login-btn" onClick={() => login('a@b.com', 'pw')}>login</button>
          <button data-testid="logout-btn" onClick={logout}>logout</button>
          <span data-testid="user">{user?.email ?? 'none'}</span>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('a@b.com'));
    expect(localStorage.getItem('event_booking_token')).toBe('tok');
    expect(setAuthToken).toHaveBeenLastCalledWith('tok');

    await act(async () => {
      fireEvent.click(screen.getByTestId('logout-btn'));
    });
    expect(setAuthToken).toHaveBeenCalledWith(null);
    expect(localStorage.getItem('event_booking_token')).toBeNull();
    expect(localStorage.getItem('event_booking_user')).toBeNull();
    expect(screen.getByTestId('user')).toHaveTextContent('none');
  });

  it('restores token and user from localStorage (try/catch tolerant)', () => {
    localStorage.setItem('event_booking_token', 'restored');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u2', email: 'r@b.com', name: 'R', role: 'USER' }),
    );

    const Harness = () => <span data-testid="user">{useAuth().user?.email ?? 'none'}</span>;
    renderWithRouter(<Harness />);
    expect(screen.getByTestId('user')).toHaveTextContent('r@b.com');
    expect(setAuthToken).toHaveBeenCalledWith('restored');
  });
});

describe('ProtectedRoute', () => {
  it('redirects to /login when not authenticated', async () => {
    const LoginPage = () => <span data-testid="login-page">login page</span>;
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <div data-testid="inner">inner</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('login-page')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('inner')).toBeNull();
  });

  it('renders children when authenticated', async () => {
    (client.post as any).mockResolvedValueOnce({ data: { access_token: 't', user: userFixture } });
    const Harness = () => {
      const { login } = useAuth();
      return (
        <div>
          <button data-testid="login-btn" onClick={() => login('a@b.com', 'pw')}>login</button>
          <ProtectedRoute>
            <div data-testid="inner">inner</div>
          </ProtectedRoute>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() => expect(screen.getByTestId('inner')).toBeInTheDocument());
  });
});

describe('AdminRoute', () => {
  it('renders children for ADMIN', async () => {
    (client.post as any).mockResolvedValueOnce({ data: { access_token: 't', user: adminFixture } });
    const Harness = () => {
      const { login } = useAuth();
      return (
        <div>
          <button data-testid="login-btn" onClick={() => login('ad@b.com', 'pw')}>login</button>
          <AdminRoute>
            <div data-testid="inner">admin inner</div>
          </AdminRoute>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() => expect(screen.getByTestId('inner')).toHaveTextContent('admin inner'));
  });

  it('does not render children for a plain USER', async () => {
    (client.post as any).mockResolvedValueOnce({ data: { access_token: 't', user: userFixture } });
    const Harness = () => {
      const { login } = useAuth();
      return (
        <div>
          <button data-testid="login-btn" onClick={() => login('a@b.com', 'pw')}>login</button>
          <AdminRoute>
            <div data-testid="inner">admin inner</div>
          </AdminRoute>
        </div>
      );
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('login-btn'));
    });
    await waitFor(() => expect(setAuthToken).toHaveBeenCalledWith('t'));
    expect(screen.queryByTestId('inner')).toBeNull();
  });

  it('redirects to /login when not authenticated', async () => {
    const LoginPage = () => <span data-testid="login-page">login page</span>;
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <AdminRoute>
                  <div data-testid="inner">admin inner</div>
                </AdminRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('login-page')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('inner')).toBeNull();
  });
});
