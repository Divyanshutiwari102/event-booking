import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <div
      data-testid="home-page"
      className="min-h-screen bg-evt-bg px-4"
    >
      <div className="max-w-3xl mx-auto pt-20 text-center">
        <h1 className="text-4xl font-bold text-evt-text mb-4">Event Booking</h1>
        <p className="text-evt-secondary text-lg mb-8">
          Browse upcoming events and book your seats in a few taps.
        </p>
        <Link
          to="/events"
          data-testid="home-explore"
          className="inline-block px-5 py-2.5 rounded-md bg-evt-primary text-white font-medium hover:bg-blue-700 transition-colors"
        >
          Explore Events
        </Link>
        <p className="mt-8 text-sm text-evt-muted">
          New here?{' '}
          <Link to="/register" className="text-evt-secondary hover:text-evt-text underline">
            Create an account
          </Link>{' '}
          or{' '}
          <Link to="/login" className="text-evt-secondary hover:text-evt-text underline">
            sign in
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
