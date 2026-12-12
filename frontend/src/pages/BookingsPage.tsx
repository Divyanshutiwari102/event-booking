import { Link } from 'react-router-dom';

export function BookingsPage() {
  return (
    <div
      data-testid="bookings-page"
      className="min-h-screen bg-evt-bg px-4 py-16"
    >
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl font-bold text-evt-text mb-6">My Bookings</h2>
        <p className="text-evt-secondary">
          Your upcoming and past bookings appear here.{' '}
          <Link to="/events" className="text-evt-secondary hover:text-evt-text underline">
            Browse events
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
