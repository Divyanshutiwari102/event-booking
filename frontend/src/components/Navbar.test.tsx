import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { Navbar } from './Navbar';
import { AuthProvider } from '../auth/AuthContext';
import { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

function position(user: any | null) {
  if (user) {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem('event_booking_user', JSON.stringify(user));
    setAuthToken('tok-abc');
  } else {
    localStorage.clear();
    setAuthToken(null);
  }
}

function renderNavbar(user: any | null = null, initialPath = '/') {
  position(user);
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<div data-testid="page-login">login</div>} />
          <Route path="/register" element={<div data-testid="page-register">register</div>} />
          <Route path="/" element={<div data-testid="page-home">home</div>} />
          <Route path="/events" element={<div data-testid="page-events">events</div>} />
          <Route path="/bookings" element={<div data-testid="page-bookings">bookings</div>} />
          <Route path="/admin" element={<div data-testid="page-admin">admin</div>} />
        </Routes>
        <Navbar />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const userFixture = { id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' as const };
const adminFixture = { ...userFixture, id: 'u2', email: 'ad@b.com', role: 'ADMIN' as const };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('Navbar', () => {
  it('guest: shows Log In / Sign Up, no logout or admin link', () => {
    renderNavbar(null);
    expect(screen.getByTestId('btn-login')).toBeInTheDocument();
    expect(screen.getByTestId('btn-register')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-logout')).toBeNull();
    expect(screen.queryByTestId('nav-admin')).toBeNull();
    expect(screen.queryByTestId('user-chip')).toBeNull();
    // Explore Events is reachable even when logged out
    expect(screen.getByTestId('nav-explore')).toBeInTheDocument();
  });

  it('user: shows name chip + logout, hides login/register', async () => {
    renderNavbar(userFixture);
    await waitFor(() => expect(screen.getByTestId('user-chip')).toHaveTextContent('Ada'));
    expect(screen.getAllByTestId('btn-logout')).toHaveLength(1);
    expect(screen.queryByTestId('btn-login')).toBeNull();
    expect(screen.queryByTestId('btn-register')).toBeNull();
    expect(screen.queryByTestId('nav-admin')).toBeNull();
  });

  it('admin: shows Admin Dashboard link', async () => {
    renderNavbar(adminFixture);
    await waitFor(() => expect(screen.getByTestId('user-chip')).toHaveTextContent('Ada'));
    await waitFor(() => expect(screen.getByTestId('nav-admin')).toBeInTheDocument());
  });

  it('shows My Bookings exactly once for a logged-in user', () => {
    renderNavbar(userFixture);
    expect(screen.getAllByTestId('nav-bookings')).toHaveLength(1);
  });

  it('does not show My Bookings for a guest', () => {
    renderNavbar(null);
    expect(screen.queryByTestId('nav-bookings')).toBeNull();
  });

  it('navigates on desktop links', () => {
    renderNavbar(null, '/');
    fireEvent.click(screen.getByTestId('nav-explore'));
    expect(screen.getByTestId('page-events')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('nav-home'));
    expect(screen.getByTestId('page-home')).toBeInTheDocument();
  });

  it('clicking Log In or Sign Up navigates to the corresponding page', () => {
    renderNavbar(null, '/');
    fireEvent.click(screen.getByTestId('btn-login'));
    expect(screen.getByTestId('page-login')).toBeInTheDocument();
  });

  it('mobile menu is closed by default and opens on hamburger click', () => {
    renderNavbar(null);
    const menu = screen.getByTestId('mobile-menu');
    expect(menu.classList.contains('hidden')).toBe(true);
    fireEvent.click(screen.getByTestId('mobile-menu-button'));
    expect(screen.getByTestId('mobile-menu').classList.contains('hidden')).toBe(false);
  });

  it('logout clears the session, removes the admin/user chrome, and goes to /login', async () => {
    renderNavbar(adminFixture, '/admin');
    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-logout'));
    });
    await waitFor(() => expect(setAuthToken).toHaveBeenCalledWith(null));
    expect(localStorage.getItem('event_booking_token')).toBeNull();
    expect(localStorage.getItem('event_booking_user')).toBeNull();
    expect(screen.queryByTestId('nav-admin')).toBeNull();
    await waitFor(() => expect(screen.queryByTestId('btn-logout')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('page-login')).toBeInTheDocument());
    // Mobile menu opens after logout only if reopened; the mobile logout
    // button (hidden by default) is gone once the session is cleared.
    expect(screen.queryByTestId('btn-logout-mobile')).toBeNull();
  });
});
