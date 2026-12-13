import { useEffect, useState } from 'react';
import client from '../api/client';

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;        // rupees, max 2 decimals (stored as paise on the backend)
  seatsAvailable: number;
}

/**
 * Event dashboard: lists upcoming events with GET /events and books seats
 * with POST /events/:id/book. The axios client baseURL is
 * http://localhost:3000/api, so these reach the backend as
 * GET /api/events and POST /api/events/:id/book respectively.
 */
export function EventsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookResult, setBookResult] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    client
      .get<Event[]>('/events')
      .then(({ data }) => {
        if (!cancelled) {
          setEvents(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            (err as { message?: string })?.message ?? 'Failed to load events.',
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const book = async (eventId: string) => {
    setBookResult({ ...bookResult, [eventId]: '' });
    try {
      await client.post<{ id: string }>(`/events/${eventId}/book`, {
        tickets: 1,
      });
      setBookResult({ ...bookResult, [eventId]: 'Booked 1 seat' });
    } catch (err: unknown) {
      setBookResult({
        ...bookResult,
        [eventId]: (err as { message?: string })?.message ?? 'Booking failed.',
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-evt-bg p-4 text-center text-evt-secondary">
        Loading events…
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-evt-bg p-4 text-center">
        <p data-testid="events-error" className="text-red-400">
          {error}
        </p>
      </div>
    );
  }

  const ordered = [...events].sort(
    (a, b) => a.dateTime.localeCompare(b.dateTime),
  );

  if (ordered.length === 0) {
    return (
      <div className="min-h-screen bg-evt-bg p-4 text-center">
        <p data-testid="events-empty" className="text-evt-secondary">
          No upcoming events.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4">
      <h2 className="text-2xl font-bold text-evt-text mb-6">Upcoming events</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {ordered.map((event) => (
          <div
            key={event.id}
            data-testid={`event-card-${event.id}`}
            className="bg-evt-surface p-6 rounded-card shadow-card border border-evt-border"
          >
            <h3 className="text-lg font-bold text-evt-text">{event.name}</h3>
            <p className="text-evt-secondary">{event.venue}</p>
            <p className="text-evt-secondary">{event.category}</p>
            <p className="text-sm text-evt-muted">{event.dateTime}</p>
            <p className="font-mono text-evt-accent">₹{event.price.toFixed(2)}</p>
            <p className="text-evt-secondary">Seats left: {event.seatsAvailable}</p>
            <button
              data-testid={`book-btn-${event.id}`}
              onClick={() => book(event.id)}
              disabled={!!bookResult[event.id]}
              className="mt-3 py-2 rounded-md font-medium text-white transition-colors disabled:bg-evt-border/50 disabled:text-evt-muted disabled:cursor-not-allowed bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
            >
              Book
            </button>
            {bookResult[event.id] && (
              <p
                data-testid={`book-result-${event.id}`}
                className={`mt-2 text-sm ${bookResult[event.id].startsWith('Booked') ? 'text-green-400' : 'text-red-400'}`}
              >
                {bookResult[event.id]}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
