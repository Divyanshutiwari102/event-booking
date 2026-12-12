import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer
      data-testid="footer-tagline"
      className="mt-auto border-t border-evt-border bg-evt-surface py-6 text-center"
    >
      <p className="text-xs text-evt-muted">
        Event Booking{' '}
        <Link to="/" className="text-evt-secondary hover:text-evt-text underline underline-offset-2">
          &rarr;
        </Link>
      </p>
    </footer>
  );
}
