import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { EventsPage } from './EventsPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

const userFixture = { id: 'u1', email: 'a@b.com', name: 'A', role: 'USER' as const };

const eventFixture = (overrides: Partial<{
  id: string;
  name: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}> = {}) => ({
  id: 'e1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'The Hall',
  category: 'Music',
  dateTime: '2026-12-15T19:00:00.000Z',
  price: 250,
  seatsAvailable: 10,
  ...overrides,
});

function renderWithRouter() {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<EventsPage />} />
          <Route path="/login" element={<div data-testid="login-page">login</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('EventsPage', () => {
  it('fetches upcoming events and renders them ordered by dateTime ascending', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e2', name: 'Late Show', dateTime: '2026-12-16T20:00:00.000Z' }),
        eventFixture({ id: 'e1', name: 'Early Show', dateTime: '2026-12-15T19:00:00.000Z' }),
        eventFixture({ id: 'e3', name: 'Mid Show', dateTime: '2026-12-15T17:00:00.000Z' }),
      ],
    });

    renderWithRouter();

    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    const cards = screen.getAllByTestId(/^event-card-/);
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.getAttribute('data-testid'))).toEqual([
      'event-card-e3',
      'event-card-e1',
      'event-card-e2',
    ]);
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('Early Show');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('The Hall');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('Music');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('₹250.00');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('Seats left: 10');
    expect(client.get).toHaveBeenCalledWith('/events');
  });

  it('shows an empty state when there are no events', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });
    renderWithRouter();
    await waitFor(() => expect(screen.getByTestId('events-empty')).toBeInTheDocument());
  });

  it('books 1 ticket for an event and shows a success message', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });
    (client.post as any).mockResolvedValueOnce({ data: { id: 'b1' } });

    renderWithRouter();
    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    await act(async () => {
      fireEvent.click(screen.getByTestId('book-btn-e1'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('book-result-e1')).toHaveTextContent('Booked 1 seat'),
    );

    expect(client.post).toHaveBeenCalledWith('/events/e1/book', { tickets: 1 });
  });

  it('shows the backend error when booking fails', async () => {
    const err = {
      statusCode: 409,
      message: 'Not enough seats available.',
      error: 'ConflictException',
    };
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });
    (client.post as any).mockRejectedValueOnce(err);

    renderWithRouter();
    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    await act(async () => {
      fireEvent.click(screen.getByTestId('book-btn-e1'));
    });
    await waitFor(() =>
      expect(screen.getByTestId('book-result-e1')).toHaveTextContent(
        'Not enough seats available.',
      ),
    );
  });
});
