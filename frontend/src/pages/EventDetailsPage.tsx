import { Link, useParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import client from '../api/client';
import { formatMoney, formatEventDate } from '../utils/format';
import { seatStatus } from '../utils/seats';
import { bookingReference } from '../utils/booking-reference';
import { useToast } from '../components/useToast.tsx';
import { CategoryImage, imageForEventCode } from '../components/CategoryImage';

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

interface ApiError {
  statusCode: number;
  message: string;
  error: string;
}

/**
 * Event details & booking page (/events/:id).
 * There is no single-event endpoint, so it loads the upcoming-event list
 * with GET /events and picks the requested event client-side. A missing
 * event renders a "not available" state. Booking posts exactly
 * { tickets: n } to POST /events/:id/book; on success it shows a toast
 * with the BKG- reference plus a link to My Bookings, and replaces the
 * form with a success state. Backend errors (e.g. 409 not-enough-seats)
 * are shown inline.
 */
export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { show } = useToast();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [booking, setBooking] = useState<{ id: string; tickets: number } | null>(null);
  const [now, setNow] = useState(new Date());
  const mounted = useRef(true);

  // Re-evaluate "Started" status (has the event started?) every 30 seconds.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Re-arm the guard on every StrictMode effect re-invocation so a pending
    // load can still call setLoading(false) after the await resolves.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoadError(null);
    setLoading(true);
    try {
      const { data } = await client.get<Event[]>('/events');
      if (!mounted.current) return;
      const found = data.find((e) => e.id === id);
      if (!found) {
        setLoadError('This event is not available.');
      } else {
        setEvent(found);
        setQty((q) => Math.min(Math.max(1, q), Math.max(1, found.seatsAvailable)));
      }
    } catch (err: unknown) {
      setLoadError((err as ApiError)?.message ?? 'Failed to load event.');
    } finally {
      if (mounted.current) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const started = event
    ? new Date(event.dateTime).getTime() <= now.getTime()
    : false;
  const seats = event ? seatStatus(event.seatsAvailable) : null;
  const canBook = Boolean(event && !started && event.seatsAvailable > 0 && !submitting);

  const decrease = useCallback(() => {
    setQty((q) => Math.max(1, q - 1));
  }, []);

  const increase = useCallback(() => {
    setQty((q) => Math.min(seats ? seats!.seats : 1, q + 1));
  }, [seats]);

  const book = async () => {
    if (!event || !canBook) return;
    setBookingError(null);
    setSubmitting(true);
    try {
      const { data } = await client.post<{ id: string; tickets: number }>(
        `/events/${id}/book`,
        { tickets: qty },
      );
      setBooking(data);
      setEvent((e) =>
        e ? { ...e, seatsAvailable: e.seatsAvailable - data.tickets } : e,
      );
      setQty(1);
      show({
        type: 'success',
        title: `Booked ${data.tickets} seat(s)`,
        detail: `Booking reference: ${bookingReference(data.id)}`,
        linkLabel: 'Go to My Bookings',
        linkTo: '/bookings',
      });
    } catch (err: unknown) {
      setBookingError((err as ApiError)?.message ?? 'Booking failed.');
    } finally {
      if (mounted.current) {
        setSubmitting(false);
      }
    }
  };

  const total = event ? qty * event.price : 0;

  if (loading) {
    return (
      <div data-testid="event-details-page" className="min-h-screen bg-evt-bg px-4 py-16">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-evt-text mb-6">Event Details</h1>
          <p data-testid="event-loading" className="text-evt-secondary">
            Loading event…
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div data-testid="event-details-page" className="min-h-screen bg-evt-bg px-4 py-16">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-evt-text mb-6">Event Details</h1>
          <p data-testid="event-not-available" className="mt-2 text-sm text-red-400 font-semibold">
            {loadError}
          </p>
          <Link
            to="/events"
            className="text-evt-secondary hover:text-evt-text underline mt-3 inline-block"
          >
            ← Browse events
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="event-details-page" className="min-h-screen bg-evt-bg px-4 py-16">
      <div className="max-w-7xl mx-auto">
        {event ? (
          <>
            <Link
              to="/events"
              className="text-evt-secondary hover:text-evt-text underline mb-4 inline-block"
            >
              ← All events
            </Link>
            <h1 className="text-3xl font-bold text-evt-text mb-6" data-testid="event-title">
              {event.name}
            </h1>
            <CategoryImage
              category={event.category}
              alt={event.name}
              src={imageForEventCode(event.eventCode, event.category)}
              className="mb-4 max-h-64 mx-auto"
              testid="event-image"
            />
            <div className="flex flex-wrap gap-2 mb-6">
              <span
                data-testid="event-category"
                className="rounded-pill border border-evt-border px-3 py-1 text-xs font-medium text-evt-secondary"
              >
                {event.category}
              </span>
              <span data-testid="event-code" className="rounded-pill border border-evt-border px-3 py-1 text-xs font-medium text-evt-muted">
                {event.eventCode}
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2 mb-8">
              <div data-testid="event-date-tile" className="rounded-card border border-evt-border p-4">
                <p className="text-xs font-medium text-evt-muted uppercase tracking-wider mb-1">
                  Date & Time
                </p>
                <p data-testid="event-date" className="text-evt-text">
                  {formatEventDate(event.dateTime)}
                </p>
              </div>
              <div data-testid="event-venue-tile" className="rounded-card border border-evt-border p-4">
                <p className="text-xs font-medium text-evt-muted uppercase tracking-wider mb-1">
                  Venue
                </p>
                <p data-testid="event-venue" className="text-evt-text">
                  {event.venue}
                </p>
              </div>
            </div>

            {started && (
              <span data-testid="event-started" className="text-sm font-semibold text-red-400 mb-6 block">
                Started — bookings are closed.
              </span>
            )}
            {!started && event.seatsAvailable === 0 && (
              <span data-testid="event-sold-out" className="text-sm font-semibold text-red-400 mb-6 block">
                Sold Out
              </span>
            )}

            {!started && event && event.seatsAvailable > 0 && (
              <>
                {booking ? (
                  <section data-testid="booking-success" className="mt-8 rounded-card border border-green-500/40 bg-green-900/20 p-6">
                    <p className="font-semibold text-green-300 mb-1">
                      Booked {booking.tickets} seat{booking.tickets === 1 ? '' : 's'}
                    </p>
                    <p data-testid="booking-reference" className="text-green-300 mb-2">
                      Reference: {bookingReference(booking.id)}
                    </p>
                    <Link
                      to="/bookings"
                      data-testid="booking-link-bookings"
                      className="text-evt-primary hover:underline font-medium"
                    >
                      View My Bookings
                    </Link>
                  </section>
                ) : (
                  <section data-testid="booking-card" className="mt-8 rounded-card border border-evt-border p-6">
                    <p data-testid="event-seats" className={`font-semibold mb-4 block ${seats!.colorClass}`}>
                      {seats!.label}
                    </p>
                    <h2 className="text-sm font-semibold text-evt-text mb-4">Book seats</h2>
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm font-medium text-evt-secondary mb-2">Price per ticket</p>
                        <p data-testid="event-price" className="font-mono text-evt-text mb-4">
                          {formatMoney(event.price)}
                        </p>
                        <div>
                          <label
                            htmlFor="ticket-qty"
                            className="block text-sm font-medium text-evt-secondary mb-2"
                          >
                            Number of tickets
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              data-testid="btn-decrease-qty"
                              aria-label="Decrease ticket quantity"
                              onClick={decrease}
                              disabled={qty <= 1}
                              className="rounded-md border border-evt-border bg-evt-border text-evt-text font-medium disabled:bg-evt-border/50 disabled:text-evt-muted disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-evt-primary"
                            >
                              −
                            </button>
                            <input
                              id="ticket-qty"
                              data-testid="ticket-qty"
                              type="number"
                              value={qty}
                              min={1}
                              max={seats!.seats}
                              readOnly
                              className="w-16 rounded-md border border-evt-border bg-evt-border text-evt-text px-3 py-2 text-center font-medium focus:outline-none focus:ring-2 focus:ring-evt-primary"
                            />
                            <button
                              data-testid="btn-increase-qty"
                              aria-label="Increase ticket quantity"
                              onClick={increase}
                              disabled={qty >= seats!.seats}
                              className="rounded-md border border-evt-border bg-evt-border text-evt-text font-medium disabled:bg-evt-border/50 disabled:text-evt-muted disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-evt-primary"
                            >
                              +
                            </button>
                            <span className="text-sm text-evt-muted ml-2">
                              Max {seats!.seats} ticket{seats!.seats === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                        {bookingError && (
                          <p data-testid="booking-error" className="mt-2 text-sm text-red-400">
                            {bookingError}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-evt-secondary">Total</p>
                        <p data-testid="booking-total" className="font-mono text-evt-text">
                          {qty} x {formatMoney(event.price)} = {formatMoney(total)}
                        </p>
                      </div>
                      <button
                        data-testid="book-btn"
                        onClick={book}
                        disabled={!canBook}
                        className={`w-full py-3 rounded-md font-medium text-white focus:outline-none focus:ring-2 focus:ring-evt-primary disabled:opacity-60 disabled:cursor-not-allowed ${
                          canBook ? '' : 'opacity-50'
                        }`}
                        style={canBook ? { background: 'linear-gradient(135deg, #7c3aed, #2563eb)' } : { background: '#334155' }}
                      >
                        {submitting ? 'Booking…' : 'Book Tickets'}
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
