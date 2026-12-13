import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { BookingsPage, type Booking } from './BookingsPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';
import { ToastProvider } from '../components/useToast.tsx';
import { Toast } from '../components/Toast';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

const userFixture = { id: 'u1', email: 'ada@example.test', name: 'Ada Lovelace', role: 'USER' as const };

const baseEvent = {
  id: 'e1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'The Hall, Mumbai',
  dateTime: '2026-12-20T19:00:00.000Z',
};

const bookingFixture = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  eventId: 'e1',
  event: { ...baseEvent },
  tickets: 2,
  unitPrice: 250,
  totalPrice: 500,
  status: 'CONFIRMED' as const,
  bookedAt: '2026-12-13T10:00:00.000Z',
  cancellable: true,
  ...overrides,
});

function renderBookings() {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
  return render(
    <MemoryRouter initialEntries={['/bookings']}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/events" element={<div data-testid="page-events">events</div>} />
          </Routes>
          <Toast />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  (client.get as any).mockReset();
  (client.post as any).mockReset();
  localStorage.clear();
  setAuthToken(null);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BookingsPage', () => {
  it('shows loading state while fetching /bookings/me', () => {
    (client.get as any).mockImplementation(() => new Promise(() => {}));
    renderBookings();
    expect(screen.getByTestId('bookings-loading')).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith('/bookings/me');
  });

  it('shows welcome card, stat cards and empty state when there are no bookings', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });
    renderBookings();
    await waitFor(() => expect(screen.getByTestId('bookings-empty')).toBeInTheDocument());

    expect(screen.getByTestId('welcome-card')).toHaveTextContent(/Welcome back, Ada Lovelace/);
    expect(screen.getByTestId('welcome-card')).toHaveTextContent('ada@example.test');
    expect(screen.getByTestId('stat-total-bookings')).toHaveTextContent('0');
    expect(screen.getByTestId('stat-upcoming-events')).toHaveTextContent('0');
    expect(screen.getByTestId('stat-recent-activity')).toHaveTextContent(/No recent bookings/);
    expect(screen.getByTestId('bookings-empty')).toHaveTextContent(/No bookings yet/);
    const findMore = screen.getByTestId('find-more-events') as HTMLAnchorElement;
    expect(findMore.href).toContain('/events');
  });

  it('lists confirmed bookings and cancels one on confirm (reloads the list from the backend)', async () => {
    const cancelled = bookingFixture({ status: 'CANCELLED' as const, cancellable: false });
    (client.get as any)
      .mockResolvedValueOnce({ data: [bookingFixture()] })
      .mockResolvedValueOnce({ data: [cancelled] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    expect(screen.getByTestId('booking-status-b1')).toHaveTextContent('CONFIRMED');
    expect(screen.getByTestId('btn-cancel-b1')).toHaveTextContent('Cancel Booking');
    expect(screen.getByTestId('booking-total-b1')).toHaveTextContent('₹500.00');

    fireEvent.click(screen.getByTestId('btn-cancel-b1'));
    expect(screen.getByTestId('cancel-confirm-yes')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('cancel-confirm-yes'));

    await waitFor(() => expect(client.post).toHaveBeenCalledWith('/bookings/b1/cancel'));
    // The list is re-loaded from GET /bookings/me after cancellation.
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
    expect((client.get as any).mock.calls.at(-1)?.[0]).toBe('/bookings/me');
    await waitFor(() => expect(screen.getByTestId('booking-status-b1')).toHaveTextContent('CANCELLED'));
    expect(screen.queryByTestId('btn-cancel-b1')).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId('toast-success')).toHaveTextContent('Booking cancelled'),
    );
  });

  it('dismisses the confirm dialog without cancelling when No is clicked', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('btn-cancel-b1'));
    fireEvent.click(screen.getByTestId('cancel-confirm-no'));
    expect(screen.queryByTestId('cancel-confirm-yes')).toBeNull();
    expect(screen.queryByTestId('cancel-confirm-no')).toBeNull();
    expect(client.post).not.toHaveBeenCalled();
    expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument();
  });

  it('shows the backend error inline when cancellation fails and keeps the row', async () => {
    const err = { statusCode: 409, message: 'Cannot cancel a started event.', error: 'ConflictException' };
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });
    (client.post as any).mockRejectedValueOnce(err);

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('btn-cancel-b1'));
    fireEvent.click(screen.getByTestId('cancel-confirm-yes'));
    await waitFor(() => expect(screen.getByTestId('bookings-error')).toHaveTextContent('Cannot cancel a started event.'));
    // Row remains and cancel button is re-enabled.
    expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument();
    expect(screen.getByTestId('btn-cancel-b1')).not.toBeDisabled();
  });

  it('shows a cancelled booking with a Cancelled badge and no cancel button', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [bookingFixture({ status: 'CANCELLED' as const, cancellable: false })],
    });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    expect(screen.getByTestId('booking-status-b1')).toHaveTextContent('CANCELLED');
    expect(screen.queryByTestId('btn-cancel-b1')).toBeNull();
  });

  it('shows stat totals across the booking list', async () => {
    const cancelledButRecent = bookingFixture({
      id: 'b2',
      status: 'CANCELLED' as const,
      cancellable: false,
      tickets: 1,
      totalPrice: 250,
      bookedAt: '2026-12-11T09:00:00.000Z',
    });
    (client.get as any).mockResolvedValueOnce({
      data: [bookingFixture(), cancelledButRecent],
    });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('stat-total-bookings')).toHaveTextContent('2'));
    await waitFor(() => expect(screen.getByTestId('stat-upcoming-events')).toHaveTextContent('1'));
    await waitFor(() =>
      expect(screen.getByTestId('stat-recent-activity')).toHaveTextContent('Booked 2 tickets'),
    );
    expect(screen.getByTestId('stat-recent-activity')).toHaveTextContent('BKG-B1');
  });

  it('disabled Cancel Booking button when the booking is not cancellable', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [bookingFixture({ cancellable: false })],
    });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    expect(screen.getByTestId('btn-cancel-b1')).toBeDisabled();
  });

  it('shows the booking reference as BKG- plus the first 8 characters of the id', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [bookingFixture({ id: 'bk-abcdef12345' })],
    });

    renderBookings();
    await waitFor(() =>
      expect(screen.getByTestId('booking-row-bk-abcdef12345')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('booking-ref-bk-abcdef12345')).toHaveTextContent('BKG-BK-ABCDE');
  });

  it('renders a CONFIRMED badge with readable dark-mode text (>= 4.5:1)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    const badge = screen.getByTestId('booking-status-b1');
    expect(badge).toHaveTextContent('CONFIRMED');
    // Dark green text on a dark surface is unreadable; use the light success text.
    expect(badge.classList.contains('text-evt-success-text')).toBe(true);
    expect(badge.classList.contains('text-evt-success-bg')).toBe(false);
    expect(badge.classList.contains('bg-evt-success-bg/10')).toBe(true);
  });

  it('renders a CANCELLED badge with readable dark-mode text', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [bookingFixture({ status: 'CANCELLED' as const, cancellable: false })],
    });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    const badge = screen.getByTestId('booking-status-b1');
    expect(badge).toHaveTextContent('CANCELLED');
    // A background-color token as text is unreadable on a dark surface; use
    // the light error text token so it passes 4.5:1 contrast.
    expect(badge.classList.contains('text-evt-error-text')).toBe(true);
    expect(badge.classList.contains('text-evt-error-bg')).toBe(false);
  });

  it('renders the booking reference in a readable dark-mode color', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    const ref = screen.getByTestId('booking-ref-b1');
    expect(ref).toHaveTextContent('BKG-B1');
    expect(ref.classList.contains('text-evt-text')).toBe(true);
    expect(ref.classList.contains('text-evt-primary')).toBe(false);
  });

  it('renders the Recent Activity label without oversizing or wrapping', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    const label = screen.getByText('Recent Activity');
    expect(label.classList.contains('text-label-md')).toBe(true);
    expect(label.classList.contains('text-display-lg')).toBe(false);
    expect(label.classList.contains('text-display-md')).toBe(false);
    expect(label.classList.contains('whitespace-nowrap')).toBe(true);
  });

  it('renders the Recent Activity value small and on one line', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    const stat = screen.getByTestId('stat-recent-activity');
    const value = Array.from(stat.querySelectorAll('span')).find((el) =>
      /Booked \d+ ticket/.test(el.textContent ?? ''),
    );
    expect(value).not.toBeNull();
    expect(value!.classList.contains('text-display-md')).toBe(false);
    expect(value!.classList.contains('text-display-lg')).toBe(false);
    expect(value!.classList.contains('text-body-md')).toBe(true);
    expect(value!.classList.contains('whitespace-nowrap')).toBe(true);
  });
});
