import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { ProtectedRoute } from './ProtectedRoute';
import { AdminRoute } from './AdminRoute';
import client, { setAuthToken, setOnUnauthorized } from '../api/client';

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

function LocationProbe() {
  const { pathname } = useLocation();
  return <span data-testid="path">{pathname}</span>;
}

const userFixture = { id: 'u1', email: 'a@b.com', name: 'A', role: 'USER' as const };
const adminFixture = { ...userFixture, role: 'ADMIN' as const, email: 'ad@b.com' };

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setAuthToken(null);
  });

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
      return <button data-testid="login-btn" onClick={() => login('a@b.com', 'pw')}>login</button>;
    };
    renderWithRouter(<Harness />);
    await act(async () => {
      await expect(screen.getByTestId('login-btn').click()).rejects.toEqual(err);
    });
    expect(setAuthToken).not.toHaveBeenCalled();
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
  it('redirects to /login when not authenticated', () => {
    renderWithRouter(
      <AuthProvider>
        <ProtectedRoute>
          <div data-testid="inner">inner</div>
        </ProtectedRoute>
        <LocationProbe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('path')).toHaveTextContent('/login');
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
    await waitFor(() => expect(screen.getByTestId('user')?.textContent).toContain('a@b.com'));
    expect(screen.queryByTestId('inner')).toBeNull();
  });

  it('redirects to /login when not authenticated', () => {
    renderWithRouter(
      <AuthProvider>
        <AdminRoute>
          <div data-testid="inner">admin inner</div>
        </AdminRoute>
        <LocationProbe />
      </AuthProvider>,
    );
    expect(screen.getByTestId('path')).toHaveTextContent('/login');
    expect(screen.queryByTestId('inner')).toBeNull();
  });
});
