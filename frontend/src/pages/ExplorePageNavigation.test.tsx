import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  MemoryRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import React from 'react';
import { vi } from 'vitest';
import { ExplorePage } from './ExplorePage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

// Read-only display of the browser location so tests can assert the URL that
// react-router actually ends up on after a filter change.
function LocationDisplay() {
  const { pathname, search } = useLocation();
  return (
    <div data-testid="loc-display">
      <span data-testid="loc-pathname">{pathname}</span>
      <span data-testid="loc-search">{search}</span>
    </div>
  );
}

const userFixture = { id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' as const };

function mockEvents(data: unknown[]) {
  (client.get as any).mockResolvedValue({ data });
}

function renderExplore(initialPath = '/events') {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <LocationDisplay />
        <Routes>
          <Route path="/events" element={<ExplorePage />} />
          <Route path="/events/search" element={<Navigate to="/events" replace />} />
          <Route path="/events/:id" element={<div data-testid="details-page" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function locationParts() {
  return {
    pathname: screen.getByTestId('loc-pathname').textContent ?? '',
    search: screen.getByTestId('loc-search').textContent ?? '',
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
  mockEvents([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ExplorePage: browser URL stays on /events when filters change', () => {
  it('keeps the URL at /events when typing the event name filter', async () => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-name'), { target: { value: 'Jazz' } });
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?name=Jazz');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('keeps the URL at /events when typing the venue filter', async () => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-venue'), { target: { value: 'Mumbai' } });
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?venue=Mumbai');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it.each([
    ['All', 'All', ''],
    ['Concert', 'concert', '?category=concert'],
    ['Conference', 'conference', '?category=conference'],
    ['Sports', 'sports', '?category=sports'],
    ['Theatre', 'theatre', '?category=theatre'],
  ])('clicking the %s category chip keeps the URL at /events', async (_label, value, expectedSearch) => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.click(screen.getByTestId(`category-chip-${value}`));
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe(expectedSearch);
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it.each([
    ['Today', 'today'],
    ['Next 7 days', 'next7'],
    ['Next 30 days', 'next30'],
  ])('clicking the %s date preset keeps the URL at /events', async (_label, preset) => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.click(screen.getByTestId(`date-preset-${preset}`));
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    // preset dates are derived into from/to and carried in the query string.
    expect(locationParts().search).toContain('from=');
    expect(locationParts().search).toContain('to=');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('picking from/to dates keeps the URL at /events with the date params', async () => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-from'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByTestId('filter-to'), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?from=2026-12-01&to=2026-12-31');
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('typing min and max price keeps the URL at /events with the price params', async () => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-min-price'), { target: { value: '100' } });
    fireEvent.change(screen.getByTestId('filter-max-price'), { target: { value: '500' } });
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?minPrice=100&maxPrice=500');
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it.each([
    ['sort-date-soonest', 'date'],
    ['sort-price-low-high', 'price-asc'],
    ['sort-price-high-low', 'price-desc'],
  ])('clicking the %s sort option keeps the URL at /events', async (_testid, _value) => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.click(screen.getByTestId(_testid));
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('clicking Clear filters returns the URL to /events with no query string', async () => {
    renderExplore();
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-name'), { target: { value: 'Jazz' } });
    await waitFor(() => expect(locationParts().search).toBe('?name=Jazz'));
    fireEvent.click(screen.getAllByTestId('clear-filters')[0]);
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('');
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('opening /events?category=conference preselects Conference and calls the API with category=conference', async () => {
    renderExplore('/events?category=conference');
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?category=conference');
    // Conference chip is preselected.
    expect(screen.getByTestId('category-chip-conference').classList.contains('bg-evt-primary')).toBe(true);
    // The API call still goes to /events/search (only the browser URL stays /events).
    await waitFor(() =>
      expect(client.get).toHaveBeenLastCalledWith('/events/search?category=conference'),
    );
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('opening /events/search redirects to /events', async () => {
    renderExplore('/events/search');
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });

  it('keeps the URL at /events under StrictMode when typing the name filter', async () => {
    localStorage.setItem('event_booking_token', 'tok-abc');
    localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
    render(
      <MemoryRouter initialEntries={['/events']}>
        <AuthProvider>
          <LocationDisplay />
          <React.StrictMode>
            <Routes>
              <Route path="/events" element={<ExplorePage />} />
              <Route
                path="/events/:id"
                element={<div data-testid="details-page" />}
              />
            </Routes>
          </React.StrictMode>
        </AuthProvider>
      </MemoryRouter>,
    );
    await waitFor(() => screen.getByTestId('filters-card'));
    fireEvent.change(screen.getByTestId('filter-name'), { target: { value: 'Jazz' } });
    await waitFor(() => expect(locationParts().pathname).toBe('/events'));
    expect(locationParts().search).toBe('?name=Jazz');
    expect(screen.getByText(/Explore Events/)).toBeInTheDocument();
    expect(screen.queryByTestId('details-page')).toBeNull();
  });
});
