import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { EventDetailsPage } from './EventDetailsPage';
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

const eventFixture = (overrides: Partial<{
  id: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}> = {}) => ({
  id: 'e1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'Blue Note, Kolkata',
  category: 'concert',
  dateTime: '2026-12-20T12:00:00.000Z',
  price: 95,
  seatsAvailable: 10,
  ...overrides,
});

function renderPage(initialPath = '/events/e1') {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/events/:id" element={<EventDetailsPage />} />
            <Route path="/bookings" element={<div data-testid="page-bookings">bookings</div>} />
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
  localStorage.clear();
  setAuthToken(null);
});

// Always leave real timers in place after a test so waitFor in later tests
// does not hang when a fake-timer test exits early.
afterEach(() => {
  vi.useRealTimers();
});

describe('EventDetailsPage', () => {
  it('loads the event from GET /events and renders its details', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-title')).toBeInTheDocument());

    expect(client.get).toHaveBeenCalledWith('/events');
    expect(screen.getByTestId('event-title')).toHaveTextContent('Jazz Night');
    expect(screen.getByTestId('event-venue')).toHaveTextContent('Blue Note, Kolkata');
    expect(screen.getByTestId('event-category')).toHaveTextContent('concert');
    expect(screen.getByTestId('event-date')).toHaveTextContent(/Dec 20/);
    expect(screen.getByTestId('event-price')).toHaveTextContent('₹95.00');
    expect(screen.getByTestId('event-seats')).toHaveTextContent('10 left');
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('1');
    expect(screen.getByTestId('book-btn')).not.toBeDisabled();
  });

  it('renders the event under React StrictMode without getting stuck loading', async () => {
    (client.get as any).mockResolvedValue({ data: [eventFixture()] });

    render(
      <React.StrictMode>
        <MemoryRouter initialEntries={['/events/e1']}>
          <AuthProvider>
            <ToastProvider>
              <Routes>
                <Route path="/events/:id" element={<EventDetailsPage />} />
                <Route path="/bookings" element={<div data-testid="page-bookings">bookings</div>} />
                <Route path="/events" element={<div data-testid="page-events">events</div>} />
              </Routes>
              <Toast />
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </React.StrictMode>,
    );

    await waitFor(() => expect(screen.getByTestId('event-title')).toHaveTextContent('Jazz Night'));
    expect(client.get).toHaveBeenCalledWith('/events');
    expect(screen.getByTestId('book-btn')).not.toBeDisabled();
  });

  it('shows a not-available state when the event is not in the list', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ id: 'e2' })] });

    renderPage('/events/e99');

    await waitFor(() => expect(screen.getByTestId('event-not-available')).toBeInTheDocument());
    expect(screen.getByTestId('event-not-available')).toHaveTextContent('This event is not available.');
    expect(screen.queryByTestId('book-btn')).toBeNull();
    expect(screen.queryByTestId('ticket-qty')).toBeNull();
  });

  it('disables booking when the event is sold out', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ seatsAvailable: 0 })] });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-sold-out')).toBeInTheDocument());
    expect(screen.queryByTestId('ticket-qty')).toBeNull();
    expect(screen.queryByTestId('book-btn')).toBeNull();
  });

  it('disables booking when the event has already started', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ dateTime: '2026-01-10T19:00:00.000Z' })] });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-started')).toBeInTheDocument());
    expect(screen.queryByTestId('book-btn')).toBeNull();
  });

  it('keeps the ticket quantity within 1..seatsAvailable', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ seatsAvailable: 2 })] });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-seats')).toHaveTextContent('2 left'));
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('1');

    const plus = screen.getByTestId('btn-increase-qty');
    const minus = screen.getByTestId('btn-decrease-qty');

    act(() => fireEvent.click(plus));
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('2');
    expect(plus).toBeDisabled();

    act(() => fireEvent.click(plus)); // past the max — ignored
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('2');

    act(() => fireEvent.click(minus));
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('1');
    expect(minus).toBeDisabled();
  });

  it('shows the line total as quantity x price', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ seatsAvailable: 5 })] });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-title')).toBeInTheDocument());

    act(() => fireEvent.click(screen.getByTestId('btn-increase-qty')));

    expect(screen.getByTestId('booking-total')).toHaveTextContent(/2 x ₹95.00 = ₹190.00/);
  });

  it('hides the booking card once the event has started (fake-timer clock)', async () => {
    vi.useFakeTimers();
    const base = new Date('2026-12-20T12:00:00.000Z');
    vi.setSystemTime(base);

    // Event starts 10 seconds after render, so it is not started yet.
    (client.get as any).mockResolvedValueOnce({
      data: [eventFixture({ dateTime: '2026-12-20T12:00:10.000Z', seatsAvailable: 5 })],
    });

    renderPage();
    await act(async () => {}); // flush the async event load
    expect(screen.getByTestId('event-title')).toBeInTheDocument();
    expect(screen.queryByTestId('book-btn')).not.toBeNull();
    expect(screen.queryByTestId('event-started')).toBeNull();

    // The state clock ticks every 30 seconds; advance past it so "now" moves
    // beyond the event start and bookings close.
    act(() => {
      vi.advanceTimersByTime(35_000);
    });

    expect(screen.queryByTestId('book-btn')).toBeNull();
    expect(screen.getByTestId('event-started')).toHaveTextContent(
      'Started — bookings are closed.',
    );

    vi.useRealTimers();
  });

  it('posts exactly { tickets: n } and shows a success toast with the BKG- reference', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ seatsAvailable: 5 })] });
    (client.post as any).mockResolvedValueOnce({ data: { id: 'b-abcdefgh', tickets: 2 } });

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-title')).toBeInTheDocument());

    act(() => fireEvent.click(screen.getByTestId('btn-increase-qty')));
    act(() => fireEvent.click(screen.getByTestId('book-btn')));

    expect(client.post).toHaveBeenCalledWith('/events/e1/book', { tickets: 2 });

    await waitFor(() => expect(screen.getByTestId('toast-success')).toBeInTheDocument());
    expect(screen.getByTestId('toast-success')).toHaveTextContent('Booked 2 seat(s)');
    expect(screen.getByTestId('toast-success')).toHaveTextContent('BKG-B-ABCDEF');
    const link = screen.getByTestId('toast-link');
    expect(link).toHaveAttribute('href', '/bookings');
    expect(link).toHaveTextContent('Go to My Bookings');
    expect(screen.queryByTestId('book-btn')).toBeNull(); // booking card replaced by success state
  });

  it('shows the backend error inline when booking fails (409)', async () => {
    const err = {
      statusCode: 409,
      message: 'Not enough seats available: only 2 seat(s) left.',
      error: 'ConflictException',
    };
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ seatsAvailable: 2 })] });
    (client.post as any).mockRejectedValueOnce(err);

    renderPage();

    await waitFor(() => expect(screen.getByTestId('event-title')).toBeInTheDocument());

    act(() => fireEvent.click(screen.getByTestId('book-btn')));

    await waitFor(() =>
      expect(screen.getByTestId('booking-error')).toHaveTextContent(
        'Not enough seats available: only 2 seat(s) left.',
      ),
    );
  });
});
