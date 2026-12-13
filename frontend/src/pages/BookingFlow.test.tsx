import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ExplorePage } from './ExplorePage';
import { EventDetailsPage } from './EventDetailsPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';
import { ToastProvider } from '../components/useToast.tsx';
import { Toast } from '../components/Toast';
import { renderStrict } from '../../tests/main';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

const userFixture = { id: 'u1', email: 'ada@example.test', name: 'Ada Lovelace', role: 'USER' as const };

const eventFixture = (overrides: Partial<{
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}> = {}) => ({
  id: 'e1',
  eventCode: 'EVT-1042',
  name: 'Jazz Night',
  venue: 'The Hall, Mumbai',
  category: 'concert',
  dateTime: '2026-12-20T19:00:00.000Z',
  price: 250,
  seatsAvailable: 5,
  ...overrides,
});

function renderFlow() {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));

  return renderStrict(
    <MemoryRouter initialEntries={['/events']}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/events" element={<ExplorePage />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />
            <Route path="/bookings" element={<div data-testid="page-bookings">bookings</div>} />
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

describe('booking flow (StrictMode)', () => {
  it('Explore card Book Now -> details page -> qty stepper -> Book Tickets -> POST { tickets: n } -> BKG- toast', async () => {
    (client.get as any).mockResolvedValue({ data: [eventFixture()] });
    (client.post as any).mockResolvedValue({ data: { id: 'b-abc', tickets: 2 } });

    renderFlow();

    // Explore lists the event; Book Now navigates to its details page.
    await waitFor(() => expect(screen.getByTestId('events-count')).toHaveTextContent('Showing 1 events'));
    fireEvent.click(screen.getByTestId('book-btn-e1'));
    await waitFor(() => expect(screen.getByTestId('event-title')).toHaveTextContent('Jazz Night'));
    expect(screen.getByTestId('event-seats')).toHaveTextContent('5 left');

    // Increase ticket quantity from 1 to 2.
    act(() => fireEvent.click(screen.getByTestId('btn-increase-qty')));
    expect(String((screen.getByTestId('ticket-qty') as HTMLInputElement).value)).toBe('2');

    fireEvent.click(screen.getByTestId('book-btn'));

    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith('/events/e1/book', { tickets: 2 }),
    );
    await waitFor(() => expect(screen.getByTestId('toast-success')).toBeInTheDocument());
    expect(screen.getByTestId('toast-success')).toHaveTextContent('Booked 2 seat(s)');
    expect(screen.getByTestId('toast-success')).toHaveTextContent('BKG-B-ABC');
    const link = screen.getByTestId('toast-link');
    expect(link).toHaveAttribute('href', '/bookings');
    expect(link).toHaveTextContent('My Bookings');
    expect(screen.queryByTestId('book-btn')).toBeNull();
  });
});
