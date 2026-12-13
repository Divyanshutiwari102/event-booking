import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

const DESKTOP_LINKS = [
  { to: '/', label: 'Home', testid: 'nav-home' },
  { to: '/events', label: 'Explore Events', testid: 'nav-explore' },
];

const navLinkBase =
  'text-sm text-evt-secondary hover:text-evt-text transition-colors';
const buttonBase =
  'text-sm font-medium rounded-md px-3 py-1.5 transition-colors hover:bg-blue-700';
const primaryButton = `${buttonBase} bg-evt-primary text-white`;

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isActive = (to: string) => location.pathname === to;

  const authedMobileLinks = (
    <>
      {DESKTOP_LINKS.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          onClick={() => setOpen(false)}
          className={`block text-sm transition-colors ${
            isActive(link.to) ? 'text-evt-accent font-medium' : 'text-evt-secondary'
          }`}
        >
          {link.label}
        </Link>
      ))}
      <Link
        to="/bookings"
        onClick={() => setOpen(false)}
        className={`block text-sm transition-colors ${
          isActive('/bookings') ? 'text-evt-accent font-medium' : 'text-evt-secondary'
        }`}
      >
        My Bookings
      </Link>
      {user?.role === 'ADMIN' && (
        <Link
          to="/admin"
          onClick={() => setOpen(false)}
          className={`block text-sm transition-colors ${
            isActive('/admin') ? 'text-evt-accent font-medium' : 'text-evt-secondary'
          }`}
        >
          Admin Dashboard
        </Link>
      )}
      <button data-testid="btn-logout-mobile" className={primaryButton} onClick={handleLogout}>
        Log out
      </button>
    </>
  );

  const guestMobileLinks = (
    <>
      <Link
        to="/register"
        onClick={() => setOpen(false)}
        className="block text-sm text-evt-secondary hover:text-evt-text"
      >
        Sign Up
      </Link>
      <Link
        to="/login"
        onClick={() => setOpen(false)}
        className="block text-sm text-evt-secondary hover:text-evt-text"
      >
        Log In
      </Link>
    </>
  );

  return (
    <nav data-testid="navbar" className="fixed top-0 left-0 right-0 z-50 bg-evt-bg border-b border-evt-border">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link
          to="/"
          data-testid="navbar-brand"
          className="font-bold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-evt-primary via-evt-accent to-evt-primary-hover"
        >
          EVENTIFY
        </Link>
        <div className="hidden md:flex items-center gap-6">
          {DESKTOP_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              data-testid={link.testid}
              className={`${
                isActive(link.to)
                  ? 'text-evt-accent font-medium'
                  : navLinkBase
              }`}
            >
              {link.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link
                to="/bookings"
                data-testid="nav-bookings"
                className={`${
                  isActive('/bookings')
                    ? 'text-evt-accent font-medium'
                    : navLinkBase
                }`}
              >
                My Bookings
              </Link>
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  data-testid="nav-admin"
                  className={`${
                    isActive('/admin')
                      ? 'text-evt-accent font-medium'
                      : navLinkBase
                  }`}
                >
                  Admin Dashboard
                </Link>
              )}
              <span
                data-testid="user-chip"
                className="text-sm text-evt-secondary truncate max-w-[160px]"
              >
                {user.name ?? user.email}
              </span>
              <button data-testid="btn-logout" className={primaryButton} onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/register"
                data-testid="btn-register"
                className={navLinkBase}
              >
                Sign Up
              </Link>
              <Link to="/login" data-testid="btn-login" className={primaryButton}>
                Log In
              </Link>
            </>
          )}
        </div>

        <button
          data-testid="mobile-menu-button"
          className="md:hidden flex items-center text-evt-text hover:text-evt-secondary"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle navigation menu"
          aria-expanded={open}
        >
          ☰
        </button>
      </div>

      <div
        data-testid="mobile-menu"
        className={`md:hidden border-t border-evt-border ${open ? '' : 'hidden'}`}
      >
        <div className="p-4 space-y-3">
          {user ? authedMobileLinks : guestMobileLinks}
        </div>
      </div>
    </nav>
  );
}
