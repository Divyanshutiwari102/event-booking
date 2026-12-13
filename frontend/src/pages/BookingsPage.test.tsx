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

const userFixture = { id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' as const };

const baseEvent = {
  id: 'e1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'The Hall, Mumbai',
  dateTime: '2026-12-20T19:00:00.000Z',
};

const bookingFixture = (overrides: Partial<Booking> = {}) => ({
  id: 'b1',
  event: { ...baseEvent },
  tickets: 2,
  total: 500,
  status: 'confirmed',
  createdAt: '2026-12-13T10:00:00.000Z',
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

  it('shows empty state with a Browse events link when there are no bookings', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });
    renderBookings();
    await waitFor(() => expect(screen.getByTestId('bookings-empty')).toBeInTheDocument());
    expect(screen.getByTestId('bookings-count')).toHaveTextContent('You have 0 booking(s)');
    expect(screen.getByTestId('bookings-empty')).toHaveTextContent(/No bookings yet/);
    expect(screen.queryByTestId('btn-cancel-')).toBeNull();
  });

  it('lists bookings and cancels one on confirm (optimistic removal + toast)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });
    (client.post as any).mockResolvedValueOnce({});

    renderBookings();
    await waitFor(() => expect(screen.getByTestId('booking-row-b1')).toBeInTheDocument());
    expect(screen.getByTestId('bookings-count')).toHaveTextContent('You have 1 booking(s)');
    expect(screen.getByTestId('booking-row-b1')).toHaveTextContent('Jazz Night');
    expect(screen.getByTestId('booking-row-b1')).toHaveTextContent('BKG-B1');
    expect(screen.getByTestId('btn-cancel-b1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-cancel-b1'));
    expect(screen.getByTestId('cancel-confirm-yes')).toBeInTheDocument();
    expect(screen.getByTestId('cancel-confirm-no')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cancel-confirm-yes'));
    await waitFor(() => expect(client.post).toHaveBeenCalledWith('/bookings/b1/cancel'));
    await waitFor(() => expect(screen.queryByTestId('booking-row-b1')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('toast-success')).toHaveTextContent('Booking cancelled'),
    );
  });

  it('dismisses the confirm dialog without cancelling when No is clicked', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [bookingFixture()] });
    (client.post as any).mockResolvedValueOnce({});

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
});
