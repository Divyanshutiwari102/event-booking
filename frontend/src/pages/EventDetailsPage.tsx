import { Link, useParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import client from '../api/client';
import { formatMoney, formatEventDate } from '../utils/format';
import { seatStatus } from '../utils/seats';
import { bookingReference } from '../utils/booking-reference';
import { useToast } from '../components/useToast.tsx';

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
    are shown inline.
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
  const mounted = useRef(true);

  // Re-evaluate "Started" status (has the event started?) every 30 seconds.
  const now = useRef(new Date());
  useEffect(() => {
    const timer = setInterval(() => { now.current = new Date(); }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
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
    ? new Date(event.dateTime).getTime() <= now.current.getTime()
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
          <p data-testid="event-not-available" className="text-red-600">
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
            <h1 className="text-2xl font-bold text-evt-text mb-2" data-testid="event-title">
              {event.name}
            </h1>
            <div className="flex flex-col md:flex-row gap-4 mb-6">
              <span
                data-testid="event-category"
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  {
                    concert: 'bg-purple-100 text-purple-900',
                    conference: 'bg-blue-100 text-blue-900',
                    sports: 'bg-green-100 text-green-900',
                    theatre: 'bg-rose-100 text-rose-900',
                  }[event.category] ?? 'bg-slate-100 text-slate-900'
                }`}
              >
                {event.category}
              </span>
              <p data-testid="event-date" className="text-evt-secondary">
                {formatEventDate(event.dateTime)}
              </p>
              <p data-testid="event-price" className="font-mono text-blue-600">
                {formatMoney(event.price)}
              </p>
            </div>
            <p data-testid="event-venue" className="text-evt-secondary mb-1">
              {event.venue}
            </p>
            <p data-testid="event-seats" className={`font-semibold ${seats!.colorClass}`}>
              {seats!.label}
            </p>

            {started && (
              <span data-testid="event-started" className="mt-2 text-sm text-red-600 font-semibold">
                Started — bookings are closed.
              </span>
            )}
            {!started && event.seatsAvailable === 0 && (
              <span data-testid="event-sold-out" className="mt-2 text-sm text-red-600 font-semibold">
                Sold Out
              </span>
            )}
          </>
        ) : null}

        {!started && event && event.seatsAvailable > 0 && (
          <>
            {booking ? (
              <section data-testid="booking-success" className="mt-8 rounded-xl border border-green-200 bg-green-50 p-6 shadow-sm">
                <p className="font-semibold text-green-900 mb-1">
                  Booked {booking.tickets} seat{booking.tickets === 1 ? '' : 's'}
                </p>
                <p data-testid="booking-reference" className="text-green-800 mb-2">
                  Reference: {bookingReference(booking.id)}
                </p>
                <Link
                  to="/bookings"
                  data-testid="booking-link-bookings"
                  className="text-green-700 hover:underline font-medium"
                >
                  View My Bookings
                </Link>
              </section>
            ) : (
              <section data-testid="booking-card" className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-sm font-semibold text-slate-900 mb-4">Book seats</h2>
                <div className="space-y-4">
              <div>
                <label
                  htmlFor="ticket-qty"
                  className="block text-sm font-medium text-slate-900 mb-2"
                >
                  Number of tickets
                </label>
                <div className="flex items-center gap-2">
                  <button
                    data-testid="btn-decrease-qty"
                    aria-label="Decrease ticket quantity"
                    onClick={decrease}
                    disabled={qty <= 1}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 font-medium disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                    className="w-16 rounded-md border border-slate-300 bg-white text-slate-900 px-3 py-2 text-center font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    data-testid="btn-increase-qty"
                    aria-label="Increase ticket quantity"
                    onClick={increase}
                    disabled={qty >= seats!.seats}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 font-medium disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    +
                  </button>
                  <span className="text-sm text-slate-500 ml-2">
                    Max {seats!.seats} ticket{seats!.seats === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              {bookingError && (
                <p data-testid="booking-error" className="mt-2 text-sm text-red-600">
                  {bookingError}
                </p>
              )}
              <button
                data-testid="book-btn"
                onClick={book}
                disabled={!canBook}
                className={`w-full py-2 rounded-md font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  canBook
                    ? 'bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-400 disabled:text-slate-600 disabled:cursor-not-allowed'
                    : 'bg-slate-400 text-slate-600 cursor-not-allowed'
                }`}
              >
                {submitting ? 'Booking…' : `Book ${qty} ticket${qty === 1 ? '' : 's'}`}
              </button>
            </div>
          </section>
        )}
      </>
    )}
      </div>
    </div>
  );
}
