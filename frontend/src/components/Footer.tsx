import { Link } from 'react-router-dom';

/**
 * Site footer (EVENTIFY dark tokens). Gradient EVENTIFY brand, muted tagline
 * and an accent-tinted home link.
 */
export function Footer() {
  return (
    <footer
      data-testid="footer-tagline"
      className="mt-auto border-t border-evt-border bg-evt-surface"
    >
      <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col items-center gap-3 text-center">
        <Link
          to="/"
          className="text-2xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-evt-primary via-evt-accent to-evt-primary-hover"
        >
          EVENTIFY
        </Link>
        <p className="text-xs text-evt-muted">
          Event Booking — browse upcoming events and book your seats.
        </p>
        <p className="text-xs text-evt-muted">
          Demo project: all events are sample data.
        </p>
        <Link
          to="/"
          className="text-xs text-evt-accent hover:text-evt-text underline underline-offset-2 transition-colors"
        >
          → Home
        </Link>
      </div>
    </footer>
  );
}
