import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import client from '../api/client';
import { formatMoney, formatEventDate } from '../utils/format';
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
  event: BookingEvent;
  tickets: number;
  total: number;
  status: 'confirmed' | 'cancelled';
  createdAt: string;
}

/**
 * My Bookings page (/bookings), behind ProtectedRoute so the user is
 * always authenticated here. Loads the logged-in user's bookings with
 * GET /bookings/me and supports cancelling with
 * POST /bookings/:id/cancel via a confirm dialog.
 *
 * NOTE: the backend contract shape for /bookings/me is not present in
 * this repo, so the `Booking` interface above is an assumption to confirm
 * against the real API. Field names used here (event.name, event.venue,
 * event.dateTime, event.eventCode, tickets, total, status) should match
 * the real backend response.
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

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client
      .get<Booking[]>('/bookings/me')
      .then(({ data }) => {
        if (!cancelled) {
          setBookings(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError((err as { message?: string })?.message ?? 'Failed to load bookings.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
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
      setBookings((bs) => bs.filter((b) => b.id !== id));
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

  return (
    <div data-testid="bookings-page" className="min-h-screen bg-evt-bg px-4">
      <div className="max-w-7xl mx-auto py-16">
        <h2 className="text-2xl font-bold text-evt-text mb-6">My Bookings</h2>
        <p data-testid="bookings-count" className="text-evt-secondary mb-8">
          You have {bookings.length} booking(s)
        </p>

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
            className="rounded-card border border-red-900/50 bg-red-900/20 p-6 text-center text-red-400 mb-8"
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
              to="/events"
              className="text-evt-accent hover:text-evt-text underline font-medium"
            >
              Browse events
            </Link>
          </div>
        )}

        {!loading && bookings.length > 0 && (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const isCancelling = cancelling.has(booking.id);
              const isActive = booking.status !== 'cancelled';
              return (
                <div
                  key={booking.id}
                  data-testid={`booking-row-${booking.id}`}
                  className="rounded-card border border-evt-border bg-evt-surface p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div>
                    <h3 className="font-semibold text-evt-text">{booking.event.name}</h3>
                    <p className="text-evt-secondary text-sm">{booking.event.venue}</p>
                    <p className="text-evt-muted text-sm">{formatEventDate(booking.event.dateTime)}</p>
                    <p className="text-evt-muted text-sm mt-1">
                      {booking.event.eventCode} • BKG-{booking.id.toUpperCase()} • {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                    <div className="text-right sm:text-left">
                      <p className="font-mono text-evt-text">{formatMoney(booking.total ?? 0)}</p>
                      <p
                        data-testid={`booking-status-${booking.id}`}
                        className={`text-xs font-semibold ${isActive ? 'text-evt-secondary' : 'text-red-400'}`}
                      >
                        {booking.status}
                      </p>
                    </div>
                    {isActive && (
                      <button
                        data-testid={`btn-cancel-${booking.id}`}
                        disabled={isCancelling}
                        onClick={() => openCancel(booking.id, booking.event.name)}
                        className="w-full sm:w-auto py-2 px-4 rounded-md border border-evt-border text-evt-secondary hover:bg-evt-input disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isCancelling ? 'Cancelling…' : 'Cancel'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {confirming.id && (
          <div
            data-testid="cancel-confirm"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          >
            <div
              data-testid="cancel-confirm-card"
              className="rounded-card border border-evt-border bg-evt-surface p-6 shadow-card w-full sm:w-80"
            >
              <h3 className="font-semibold text-evt-text mb-2">Cancel booking?</h3>
              <p
                data-testid="cancel-confirm-message"
                className="text-evt-secondary mb-3 text-sm"
              >
                This will cancel your booking for{' '}
                <span className="text-evt-text font-medium">{confirming.eventName}</span>.
                This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  data-testid="cancel-confirm-no"
                  onClick={closeCancel}
                  className="flex-1 py-2 rounded-md border border-evt-border bg-evt-surface text-evt-secondary hover:bg-evt-input"
                >
                  No
                </button>
                <button
                  data-testid="cancel-confirm-yes"
                  onClick={submitCancel}
                  disabled={cancelling.has(confirming.id!)}
                  className="flex-1 py-2 rounded-md font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
                >
                  {cancelling.has(confirming.id!) ? 'Cancelling…' : 'Yes, cancel'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
