import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import client from '../api/client';
import { formatMoney, formatEventDate } from '../utils/format';
import { seatStatus } from '../utils/seats';
import {
  CategoryImage,
  IMAGE_BY_CATEGORY,
  imageForEventCode,
} from '../components/CategoryImage';

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}

const CATEGORY_TILES = [
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'sports', label: 'Sports' },
  { value: 'theatre', label: 'Theatre' },
];

const CATEGORY_SELECT = [
  { value: 'all', label: 'All Categories' },
  ...CATEGORY_TILES,
];

/** Small event card used on the home featured section. */
function EventCard({ event, onBook }: { event: Event; onBook: () => void }) {
  const seats = seatStatus(event.seatsAvailable);
  const isStarted = new Date(event.dateTime).getTime() <= new Date().getTime();
  const disabled = isStarted || event.seatsAvailable === 0;

  return (
    <div
      data-testid={`home-event-card-${event.id}`}
      className="rounded-card border border-evt-border bg-evt-surface p-4 shadow-sm flex flex-col gap-3"
    >
      <div className="flex items-start gap-3">
        <span
          data-testid={`home-event-badge-${event.id}`}
          className="rounded-pill border border-evt-border px-3 py-1 text-xs font-medium text-evt-secondary"
        >
          {event.category}
        </span>
        {isStarted && (
          <span className="ml-auto text-xs font-semibold text-red-400">Started</span>
        )}
      </div>
      <CategoryImage
        category={event.category}
        alt={event.name}
        src={imageForEventCode(event.eventCode, event.category)}
        className="mb-3"
        data-testid={`home-event-image-${event.id}`}
      />
      <h3 className="font-semibold text-evt-text">{event.name}</h3>
      <p className="text-evt-muted text-sm">{event.venue}</p>
      <p className="text-evt-secondary text-sm">{formatEventDate(event.dateTime)}</p>
      <div className="mt-auto pt-2 flex items-center justify-between">
        <span className={`font-semibold ${seats.colorClass}`}>{seats.label}</span>
        <span className="font-mono text-evt-primary">{formatMoney(event.price)}</span>
      </div>
      {disabled ? (
        <button
          data-testid={`home-event-book-${event.id}`}
          disabled
          className="w-full py-2 rounded-md bg-evt-border/50 text-evt-muted font-medium cursor-not-allowed"
        >
          {isStarted ? 'Started' : 'Sold Out'}
        </button>
      ) : (
        <button
          data-testid={`home-event-book-${event.id}`}
          onClick={onBook}
          className="w-full py-2 rounded-md font-medium text-white transition-colors bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
        >
          Book Now
        </button>
      )}
    </div>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  // Only authenticated users hit the API. Guests never call /events — the
  // featured section renders a "Sign in to see events" prompt instead.
  useEffect(() => {
    if (!user) {
      setEvents([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    client
      .get<Event[]>('/events')
      .then(({ data }) => {
        setEvents(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [user]);

  const counts = CATEGORY_TILES.reduce(
    (acc, tile) => ({
      ...acc,
      [tile.value]: events.filter((e) => e.category === tile.value).length,
    }),
    {} as Record<string, number>,
  );

  const featured = events.filter(
    (e) =>
      (category === 'all' || e.category === category) &&
      (e.name.toLowerCase().includes(search.toLowerCase()) ||
        e.venue.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div data-testid="home-page" className="min-h-screen bg-evt-bg px-4">
      <div className="max-w-7xl mx-auto">
        {/* Hero */}
        <div className="pt-20 pb-12 text-center">
          <h1 className="text-4xl font-bold text-evt-text mb-4">Event Booking</h1>
          <p className="text-evt-secondary text-lg mb-8">
            Browse upcoming events and book your seats in a few taps.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-10">
            <input
              data-testid="home-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, venues…"
              className="w-full sm:w-80 rounded-md border border-evt-border bg-evt-input text-evt-text px-4 py-3 text-sm focus:ring-2 focus:ring-evt-primary outline-none"
            />
            <select
              data-testid="home-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-md border border-evt-border bg-evt-input text-evt-text px-4 py-3 text-sm focus:ring-2 focus:ring-evt-primary outline-none"
            >
              {CATEGORY_SELECT.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              data-testid="home-explore"
              onClick={() => navigate('/events')}
              className="px-6 py-3 rounded-md font-medium text-white transition-colors shadow-lg bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
            >
              Explore Events
            </button>
          </div>
        </div>

        {/* Category tiles — four tiles with real counts */}
        <section className="mb-12">
          <h2 className="text-xl font-bold text-evt-text mb-6">Categories</h2>
          <div className="grid gap-4 md:grid-cols-4">
            {CATEGORY_TILES.map((tile) => (
              <div
                key={tile.value}
                data-testid={`home-category-${tile.value}`}
                className="rounded-card border border-evt-border bg-evt-surface p-6 text-center"
                onClick={() => navigate(`/events?category=${tile.value}`)}
              >
                <CategoryImage
                  category={tile.value}
                  alt={`${tile.label} category`}
                  src={IMAGE_BY_CATEGORY[tile.value][0]}
                  testid={`home-category-image-${tile.value}`}
                />
                <span
                  className="text-evt-muted text-xs uppercase tracking-wider block mb-2"
                >
                  {tile.label}
                </span>
                <span data-testid={`home-category-count-${tile.value}`} className="text-2xl font-bold text-evt-text">
                  {counts[tile.value]}
                </span>
                <span className="text-evt-muted text-xs mt-2 block">events</span>
              </div>
            ))}
          </div>
        </section>

        {/* Featured Events */}
        <section>
          <h2 className="text-xl font-bold text-evt-text mb-6">
            Featured Events
          </h2>
          {!user && (
            <div data-testid="home-featured-signin" className="rounded-card border border-evt-border bg-evt-surface p-12 text-center">
              <p className="text-evt-secondary mb-4">Sign in to see events</p>
              <Link
                to="/login"
                className="text-evt-accent hover:text-evt-text underline font-medium"
              >
                Sign in →
              </Link>
            </div>
          )}
          {user && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {loading ? (
                <div className="col-span-3 text-evt-secondary text-center pt-8">
                  Loading events…
                </div>
              ) : featured.length === 0 ? (
                <p className="col-span-3 text-evt-secondary text-center pt-8">
                  No featured events.
                </p>
              ) : (
                featured.map(
                  (event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onBook={() => navigate(`/events/${event.id}`)}
                    />
                  ),
                )
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
