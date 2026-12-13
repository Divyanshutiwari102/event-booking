import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { HomePage } from './HomePage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { get: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/events" element={<div data-testid="page-events">events</div>} />
          <Route path="/login" element={<div data-testid="page-login">login</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const eventFixture = (overrides: Partial<{
  id: string;
  name: string;
  category: string;
  price: number;
  seatsAvailable: number;
}> = {}) => ({
  id: 'e1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'The Hall',
  category: 'concert',
  dateTime: '2026-12-20T19:00:00.000Z',
  price: 250,
  seatsAvailable: 10,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('HomePage', () => {
  it('guest: shows hero, category tiles and sign-in prompt, makes no API call', () => {
    renderHome();

    expect(screen.getByTestId('home-page')).toBeInTheDocument();
    expect(screen.getByTestId('home-search')).toBeInTheDocument();
    expect(screen.getByTestId('home-category')).toBeInTheDocument();
    expect(screen.getByTestId('home-explore')).toBeInTheDocument();
    // Four category tiles with real (zero, no data fetched) counts.
    expect(screen.getByTestId('home-category-concert')).toBeInTheDocument();
    expect(screen.getByTestId('home-category-conference')).toBeInTheDocument();
    expect(screen.getByTestId('home-category-sports')).toBeInTheDocument();
    expect(screen.getByTestId('home-category-theatre')).toBeInTheDocument();
    expect(screen.getByTestId('home-category-count-concert')).toHaveTextContent('0');
    // Featured area shows the sign-in prompt, no event cards.
    expect(screen.getByTestId('home-featured-signin')).toHaveTextContent(
      'Sign in to see events',
    );
    expect(screen.queryByTestId(/^home-event-card-/)).toBeNull();
    expect(client.get).not.toHaveBeenCalled();
  });

  it('guest: clicking Explore navigates to /events', () => {
    renderHome();
    fireEvent.click(screen.getByTestId('home-explore'));
    expect(screen.getByTestId('page-events')).toBeInTheDocument();
  });

  it('user: fetches /events, shows category tile counts and featured cards', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' }),
    );
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e1', category: 'concert', seatsAvailable: 10 }),
        eventFixture({ id: 'e2', name: 'Tech Talk', category: 'conference', seatsAvailable: 5 }),
        eventFixture({ id: 'e3', name: 'Finals', category: 'sports', seatsAvailable: 0 }),
      ],
    });

    renderHome();

    await waitFor(() => expect(client.get).toHaveBeenCalledWith('/events'));
    await waitFor(() => expect(screen.getByTestId('home-event-card-e1')).toBeInTheDocument());

    expect(screen.getByTestId('home-category-count-concert')).toHaveTextContent('1');
    expect(screen.getByTestId('home-category-count-conference')).toHaveTextContent('1');
    expect(screen.getByTestId('home-category-count-sports')).toHaveTextContent('1');
    expect(screen.getByTestId('home-category-count-theatre')).toHaveTextContent('0');
    expect(screen.getByTestId('home-event-card-e1')).toHaveTextContent('Jazz Night');
    expect(screen.getByTestId('home-event-card-e3')).toHaveTextContent('Sold Out');
    // Sign-in prompt must not appear for a logged-in user.
    expect(screen.queryByTestId('home-featured-signin')).toBeNull();
  });

  it('user: category select filters featured events', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' }),
    );
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e1', category: 'concert' }),
        eventFixture({ id: 'e2', name: 'Tech Talk', category: 'conference' }),
      ],
    });

    renderHome();
    await waitFor(() => expect(screen.getByTestId('home-event-card-e1')).toBeInTheDocument());

    fireEvent.change(screen.getByTestId('home-category') as HTMLSelectElement, {
      target: { value: 'conference' },
    });
    await waitFor(() =>
      expect(screen.queryByTestId('home-event-card-e1')).toBeNull(),
    );
    expect(screen.getByTestId('home-event-card-e2')).toBeInTheDocument();
  });

  it('user: clicking Book Now on an event card navigates to /events/:id (StrictMode)', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' }),
    );
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ id: 'e1' })] });

    render(
      <React.StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route
                path="/events/:id"
                element={<div data-testid="page-event-details">event details</div>}
              />
              <Route path="/events" element={<div data-testid="page-events">events</div>} />
              <Route path="/login" element={<div data-testid="page-login">login</div>} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </React.StrictMode>,
    );

    await waitFor(() => expect(screen.getByTestId('home-event-card-e1')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('home-event-book-e1'));
    await waitFor(() => expect(screen.getByTestId('page-event-details')).toBeInTheDocument());
  });

  it('user: category tile click navigates to /events?category=concert (StrictMode)', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' }),
    );
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture({ id: 'e1', category: 'concert' })] });

    render(
      <React.StrictMode>
        <MemoryRouter initialEntries={['/']}>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/events" element={<div data-testid="page-events">events</div>} />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </React.StrictMode>,
    );

    await waitFor(() => expect(screen.getByTestId('home-category-concert')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('home-category-concert'));
    await waitFor(() =>
      expect(screen.getByTestId('page-events')).toBeInTheDocument(),
    );
  });

  it('user: typing in the home search filters the featured events', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem(
      'event_booking_user',
      JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' }),
    );
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e1', name: 'Jazz Night', category: 'concert' }),
        eventFixture({ id: 'e2', name: 'Tech Talk', category: 'conference' }),
      ],
    });

    renderHome();
    await waitFor(() => expect(screen.getByTestId('home-event-card-e1')).toBeInTheDocument());

    fireEvent.change(screen.getByTestId('home-search'), { target: { value: 'Jazz' } });
    await waitFor(() => expect(screen.queryByTestId('home-event-card-e2')).toBeNull());
    expect(screen.getByTestId('home-event-card-e1')).toBeInTheDocument();
  });

});
