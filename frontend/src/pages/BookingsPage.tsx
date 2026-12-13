import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import client from '../api/client';
import { formatDateShort, formatEventDate, formatMoney } from '../utils/format';
import { bookingReference } from '../utils/booking-reference';
import { useToast } from '../components/useToast.tsx';

export interface BookingEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  dateTime: string;
}

export interface Booking {
  id: string;
  eventId: string;
  event: BookingEvent;
  tickets: number;
  unitPrice: number;          // rupees, max 2 decimals
  totalPrice: number;         // rupees, max 2 decimals
  status: 'CONFIRMED' | 'CANCELLED';
  bookedAt: string;           // ISO-8601 instant
  cancellable: boolean;       // can still be cancelled (event hasn't started, current user)
}

/**
 * Count of upcoming confirmed bookings (event starts after now).
 */
function upcomingCount(bookings: Booking[]): number {
  const now = Date.now();
  return bookings.filter((b) => b.status === 'CONFIRMED' && new Date(b.event.dateTime).getTime() > now).length;
}

/**
 * Most recent booking by bookedAt. Undefined when the list is empty.
 */
function latestBooking(bookings: Booking[]): Booking | undefined {
  return [...bookings].sort((a, b) => b.bookedAt.localeCompare(a.bookedAt))[0];
}

/**
 * My Bookings page (/bookings), behind ProtectedRoute so the user is
 * always authenticated here. Loads the logged-in user's bookings with
 * GET /bookings/me and supports cancelling with
 * POST /bookings/:id/cancel via a confirm dialog.
 *
 * Backend contract per the assessment PDF: status is 'CONFIRMED' or
 * 'CANCELLED'; amount fields (unitPrice/totalPrice) are rupees; the
 * user id comes from the JWT, never the request body.
 */
export function BookingsPage() {
  const { show } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<{
    id: string | null;
    eventName: string | null;
  }>({ id: null, eventName: null });

  const loadBookings = () => {
    setLoading(true);
    setError(null);
    return client
      .get<Booking[]>('/bookings/me')
      .then(({ data }) => setBookings(data))
      .catch((err: unknown) => {
        setError((err as { message?: string })?.message ?? 'Failed to load bookings.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const openCancel = (id: string, eventName: string) => {
    setError(null);
    setConfirming({ id, eventName });
  };

  const closeCancel = () => setConfirming({ id: null, eventName: null });

  const submitCancel = async () => {
    const { id, eventName } = confirming;
    if (!id) return;
    setCancelling((s) => new Set([...s, id]));
    try {
      await client.post(`/bookings/${id}/cancel`);
      // Reload the list from the backend so cancelled state is authoritative.
      await loadBookings();
      show({
        type: 'success',
        title: 'Booking cancelled',
        detail: eventName ? `Your booking for ${eventName} has been cancelled.` : undefined,
      });
    } catch (err: unknown) {
      setError((err as { message?: string })?.message ?? 'Cancellation failed.');
    } finally {
      setCancelling((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
      closeCancel();
    }
  };

  const totalTickets = bookings.reduce((sum, b) => sum + b.tickets, 0);
  const activity = latestBooking(bookings);

  return (
    <div data-testid="bookings-page" className="min-h-screen bg-evt-bg px-4">
      <div className="max-w-7xl mx-auto py-6 lg:py-section">
        {/* Welcome */}
        <section
          data-testid="welcome-card"
          className="rounded-lg border border-evt-border bg-evt-surface p-6 lg:p-gutter-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8"
        >
          <div>
            <h1 className="text-headline-lg font-semibold text-evt-text mb-1">
              Welcome back, {userName()}
            </h1>
            <p className="text-body-sm text-evt-secondary">{userEmail()}</p>
          </div>
          <Link
            data-testid="find-more-events"
            to="/events"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border border-evt-border bg-evt-raised text-evt-text font-semibold text-base hover:bg-evt-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Find More Events
          </Link>
        </section>

        {/* Stat cards */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-gutter-lg mb-8">
          <article data-testid="stat-total-bookings" className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-md font-semibold text-evt-secondary">Total Bookings</span>
              <span className="material-symbols-outlined text-evt-text">confirmation_number</span>
            </div>
            <span className="text-display-md font-mono tabular-nums text-evt-text">{bookings.length}</span>
            <span className="text-body-sm text-evt-secondary">
              {totalTickets} total ticket{totalTickets === 1 ? '' : 's'} reserved
            </span>
          </article>
          <article data-testid="stat-upcoming-events" className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-md font-semibold text-evt-secondary">Upcoming Events</span>
              <span className="material-symbols-outlined text-evt-text">event</span>
            </div>
            <span className="text-display-md font-mono tabular-nums text-evt-text">{upcomingCount(bookings)}</span>
            <span className="text-body-sm text-evt-secondary">
              {upcomingEventsNext(bookings) ?? 'No upcoming events'}
            </span>
          </article>
          <article data-testid="stat-recent-activity" className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-md font-semibold text-evt-secondary whitespace-nowrap">Recent Activity</span>
              <span className="material-symbols-outlined text-evt-text">history</span>
            </div>
            {activity ? (
              <>
                <span className="text-body-md font-mono tabular-nums text-evt-text whitespace-nowrap">
                  Booked {activity.tickets} ticket{activity.tickets === 1 ? '' : 's'}
                </span>
                <span className="text-body-sm text-evt-secondary">
                  {formatDateShort(activity.bookedAt)} · {bookingReference(activity.id)}
                </span>
              </>
            ) : (
              <>
                <span className="text-body-md font-mono tabular-nums text-evt-text whitespace-nowrap">—</span>
                <span className="text-body-sm text-evt-secondary">No recent bookings</span>
              </>
            )}
          </article>
        </section>

        {/* Bookings list */}
        <h2 className="text-headline-md font-semibold text-evt-text mb-4">My Bookings</h2>

        {loading && (
          <div
            data-testid="bookings-loading"
            className="rounded-card border border-evt-border bg-evt-surface p-12 text-center text-evt-secondary"
          >
            Loading your bookings…
          </div>
        )}

        {!loading && error && (
          <div
            data-testid="bookings-error"
            className="rounded-card border border-evt-border bg-evt-surface p-6 text-center text-evt-error mb-8"
          >
            {error}
          </div>
        )}

        {!loading && !error && bookings.length === 0 && (
          <div
            data-testid="bookings-empty"
            className="rounded-card border border-evt-border bg-evt-surface p-12 text-center text-evt-secondary mb-8"
          >
            <p className="mb-4">No bookings yet.</p>
            <Link
              data-testid="browse-events-link"
              to="/events"
              className="text-evt-accent hover:text-evt-text underline font-semibold"
            >
              Browse events
            </Link>
          </div>
        )}

        {!loading && bookings.length > 0 && (
          <div className="flex flex-col gap-3 md:gap-gutter-xs">
            {bookings.map((booking) => {
              const isCancelling = cancelling.has(booking.id);
              const isConfirmed = booking.status === 'CONFIRMED';
              return (
                <div
                  key={booking.id}
                  data-testid={`booking-row-${booking.id}`}
                  className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center gap-4 w-full md:w-auto">
                    <span
                      data-testid={`booking-ref-${booking.id}`}
                      className="mono-md font-medium text-evt-text"
                    >
                      {bookingReference(booking.id)}
                    </span>
                    <span
                      data-testid={`booking-status-${booking.id}`}
                      className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold ${
                        isConfirmed
                          ? 'border-evt-success-bg bg-evt-success-bg/10 text-evt-success-text'
                          : 'border-evt-error-bg bg-evt-error-bg/10 text-evt-error-text'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <h3 className="font-semibold text-evt-text">{booking.event.name}</h3>
                      <p className="text-body-sm text-evt-secondary">
                        {formatEventDate(booking.event.dateTime)} · Booked {formatDateShort(booking.bookedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 w-full md:w-auto">
                    <div className="text-right sm:text-left flex flex-col gap-0.5">
                      <p className="text-body-sm text-evt-secondary">
                        {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'}
                      </p>
                      <p
                        data-testid={`booking-total-${booking.id}`}
                        className="font-mono mono-md tabular-nums text-evt-text"
                      >
                        {formatMoney(booking.totalPrice)}
                      </p>
                    </div>
                    {isConfirmed && (
                      <button
                        data-testid={`btn-cancel-${booking.id}`}
                        disabled={isCancelling || !booking.cancellable}
                        onClick={() => openCancel(booking.id, booking.event.name)}
                        className="px-6 py-2.5 rounded-lg border border-evt-border bg-evt-error-bg text-evt-error-text font-semibold text-base hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {isCancelling ? 'Cancelling…' : 'Cancel Booking'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cancel confirm dialog */}
        {confirming.id && (
          <div
            data-testid="cancel-confirm"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          >
            <div
              data-testid="cancel-confirm-card"
              className="rounded-lg border border-evt-border bg-evt-surface p-8 shadow-card w-full max-w-md"
            >
              <h2 className="text-title-lg font-semibold text-evt-text mb-2">Cancel Booking?</h2>
              <p
                data-testid="cancel-confirm-message"
                className="text-body-sm text-evt-secondary mb-6"
              >
                Are you sure you want to cancel{' '}
                <span className="font-mono mono-md text-evt-text">{bookingReference(confirming.id)}</span>?
                Your seats will be released and any payment refunded within 3–5 business days.
              </p>
              <div className="flex items-center justify-end gap-3">
                <button
                  data-testid="cancel-confirm-no"
                  onClick={closeCancel}
                  className="px-6 py-2.5 rounded-lg border border-evt-border bg-evt-raised text-evt-text font-semibold text-base hover:bg-evt-input transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Keep Tickets
                </button>
                <button
                  data-testid="cancel-confirm-yes"
                  onClick={submitCancel}
                  disabled={cancelling.has(confirming.id!)}
                  className="px-6 py-2.5 rounded-lg border border-evt-border bg-evt-error-bg text-evt-error-text font-semibold text-base hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {cancelling.has(confirming.id!) ? 'Cancelling…' : 'Cancel Booking'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function userName(): string | null {
  try {
    const user = JSON.parse(localStorage.getItem('event_booking_user') ?? 'null');
    return user?.name ?? null;
  } catch {
    return null;
  }
}

function userEmail(): string | null {
  try {
    const user = JSON.parse(localStorage.getItem('event_booking_user') ?? 'null');
    return user?.email ?? null;
  } catch {
    return null;
  }
}

function upcomingEventsNext(bookings: Booking[]): string | undefined {
  const upcoming = bookings
    .filter((b) => b.status === 'CONFIRMED' && new Date(b.event.dateTime).getTime() > Date.now())
    .sort((a, b) => new Date(a.event.dateTime).getTime() - new Date(b.event.dateTime).getTime());
  if (!upcoming.length) return undefined;
  return `Next: ${upcoming[0].event.name}`;
}

