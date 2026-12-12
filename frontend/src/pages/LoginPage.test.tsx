import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { LoginPage } from './LoginPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

function renderWithRouter(initialPath = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div data-testid="home">home</div>} />
          <Route path="/register" element={<div data-testid="register-page">register</div>} />
          <Route path="/events" element={<div data-testid="page-events">events</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const userFixture = { id: 'u1', email: 'a@b.com', name: 'A', role: 'USER' as const };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('LoginPage', () => {
  it('posts credentials, stores the session, and navigates to / on success', async () => {
    (client.post as any).mockResolvedValueOnce({
      data: { access_token: 'tok-123', user: userFixture },
    });

    renderWithRouter();
    await act(async () => {
      fireEvent.change(screen.getByTestId('login-email'), {
        target: { value: 'a@b.com' },
      });
      fireEvent.change(screen.getByTestId('login-password'), {
        target: { value: 'correct1234' },
      });
      fireEvent.click(screen.getByTestId('login-submit'));
    });

    await waitFor(() => expect(screen.getByTestId('home')).toBeInTheDocument());

    expect(client.post).toHaveBeenCalledWith('/auth/login', {
      email: 'a@b.com',
      password: 'correct1234',
    });
    expect(setAuthToken).toHaveBeenCalledWith('tok-123');
    expect(localStorage.getItem('event_booking_token')).toBe('tok-123');
  });

  it('shows the backend error message and stays on /login when login fails', async () => {
    const err = {
      statusCode: 401,
      message: 'Invalid credentials',
      error: 'UnauthorizedException',
    };
    (client.post as any).mockRejectedValueOnce(err);

    renderWithRouter();
    await act(async () => {
      fireEvent.change(screen.getByTestId('login-email'), {
        target: { value: 'a@b.com' },
      });
      fireEvent.change(screen.getByTestId('login-password'), {
        target: { value: 'correct1234wrong' },
      });
      fireEvent.click(screen.getByTestId('login-submit'));
    });

    await waitFor(() =>
      expect(screen.getByTestId('login-error')).toHaveTextContent(
        'Invalid credentials',
      ),
    );
    expect(screen.queryByTestId('home')).toBeNull();
    expect(localStorage.getItem('event_booking_token')).toBeNull();
  });

  it('navigates to the returnTo query param after login when present', async () => {
    (client.post as any).mockResolvedValueOnce({
      data: { access_token: 'tok-123', user: userFixture },
    });

    renderWithRouter('/login?returnTo=/events');
    await act(async () => {
      fireEvent.change(screen.getByTestId('login-email'), {
        target: { value: 'a@b.com' },
      });
      fireEvent.change(screen.getByTestId('login-password'), {
        target: { value: 'correct1234' },
      });
      fireEvent.click(screen.getByTestId('login-submit'));
    });

    await waitFor(() => expect(screen.getByTestId('page-events')).toBeInTheDocument());
    expect(client.post).toHaveBeenCalledWith('/auth/login', {
      email: 'a@b.com',
      password: 'correct1234',
    });
  });
});
