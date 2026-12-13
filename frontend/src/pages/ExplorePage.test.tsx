import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ExplorePage } from './ExplorePage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';
import { buildSearchQuery, localDateString } from '../utils/build-search-query';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

// react-router's navigate() dispatched inside the React flush poisons vitest
// fake timers: debounce searches scheduled in that same flush never fire.
// Stub navigate here and assert navigation intent on the stub instead of
// performing real navigation. Assigned after vi.mock registration so the
// hoisted factory only reads it at call time (no TDZ).
let navigateMock: ReturnType<typeof vi.fn>;

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => navigateMock!,
    // provideSearchParams() is never written to by ExplorePage; it only reads
    // the initial query, so an empty read-only search params is sufficient.
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
  };
});

navigateMock = vi.fn();

const today = localDateString();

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
  seatsAvailable: 48,
  ...overrides,
});

function renderExplore(initialPath = '/events') {
  localStorage.clear();
  setAuthToken(null);
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/events" element={<ExplorePage />} />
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

// Always leave real timers in place after a test, even when a fake-timer
// test fails before calling vi.useRealTimers() — otherwise waitFor in later
// tests hangs until its 5s timeout.
afterEach(() => {
  vi.useRealTimers();
});

describe('ExplorePage', () => {
  it('loads upcoming events from GET /events when no filters are set', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e2', name: 'Late Show', dateTime: '2026-12-21T20:00:00.000Z', seatsAvailable: 5 }),
        eventFixture({ id: 'e1', name: 'Early Show', seatsAvailable: 48 }),
        eventFixture({ id: 'e3', name: 'Mid Show', dateTime: '2026-12-20T17:00:00.000Z', seatsAvailable: 0 }),
      ],
    });

    renderExplore();

    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    const cards = screen.getAllByTestId(/^event-card-/);
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.getAttribute('data-testid'))).toEqual([
      'event-card-e3',
      'event-card-e1',
      'event-card-e2',
    ]);
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('Early Show');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('The Hall, Mumbai');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('concert');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('₹250.00');
    expect(screen.getByTestId('event-card-e1')).toHaveTextContent('48 left');
    expect(screen.getByTestId('event-card-e3')).toHaveTextContent('Sold Out');
    expect(screen.getByTestId('book-btn-e3')).toBeDisabled();
    expect(screen.getByTestId('events-count')).toHaveTextContent('Showing 3 events');
    expect(client.get).toHaveBeenCalledWith('/events');
    expect(screen.queryByTestId('skeleton')).toBeNull();
  });

  it('shows skeletons while loading', async () => {
    let resolveLoad: (value: any) => void;
    (client.get as any).mockImplementation(() =>
      new Promise((resolve) => {
        resolveLoad = resolve;
      }),
    );

    renderExplore();
    expect(screen.getAllByTestId('skeleton')).toHaveLength(3);

    await act(async () => {
      resolveLoad({ data: [] });
    });
    await waitFor(() => expect(screen.queryByTestId('skeleton')).toBeNull());
  });

  it('renders an event whose date is in the past as Started', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [eventFixture({ id: 'e9', dateTime: '2020-01-01T10:00:00.000Z' })],
    });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('event-card-e9')).toBeInTheDocument());
    expect(screen.getByTestId('event-card-e9')).toHaveTextContent('Started');
    expect(screen.queryByTestId('book-btn-e9')).toBeNull();
  });

  it('debounces filter changes and calls GET /events/search with built query', async () => {
    vi.useFakeTimers();
    (client.get as any).mockResolvedValueOnce({ data: [] });

    renderExplore();
    expect(client.get).toHaveBeenLastCalledWith('/events');
    await act(async () => {}); // flush initial-load state updates before interacting

    fireEvent.change(screen.getByTestId('filter-name'), { target: { value: 'Jazz' } });
    expect(client.get).toHaveBeenLastCalledWith('/events'); // not yet

    await act(async () => {
      vi.advanceTimersByTime(399);
    });
    expect(client.get).toHaveBeenLastCalledWith('/events'); // still not

    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    const expected = `/events/search?${buildSearchQuery({ name: 'Jazz' }).toString()}`;
    expect(client.get).toHaveBeenLastCalledWith(expected);
    vi.useRealTimers();
  });

  it('filters by category chip', async () => {
    vi.useFakeTimers();
    (client.get as any).mockResolvedValueOnce({ data: [] });

    renderExplore();
    await act(async () => {}); // flush initial-load state updates before interacting

    fireEvent.click(screen.getByTestId('category-chip-concert'));

    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expect(client.get).toHaveBeenLastCalledWith('/events/search?category=concert');
    vi.useRealTimers();
  });

  it('filters by date preset (Next 7 days)', async () => {
    vi.useFakeTimers();
    (client.get as any).mockResolvedValueOnce({ data: [] });

    renderExplore();
    await act(async () => {}); // flush initial-load state updates before interacting

    fireEvent.click(screen.getByTestId('date-preset-next7'));

    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    const from = today;
    const to = localDateString(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    expect(client.get).toHaveBeenLastCalledWith(`/events/search?from=${from}&to=${to}`);
    vi.useRealTimers();
  });

  it('guards minPrice > maxPrice with an inline message and no search call', async () => {
    vi.useFakeTimers();
    (client.get as any).mockResolvedValueOnce({ data: [] });

    renderExplore();
    expect(client.get).toHaveBeenLastCalledWith('/events');
    await act(async () => {}); // flush initial-load state updates before interacting

    fireEvent.change(screen.getByTestId('filter-min-price'), { target: { value: '500' } });
    fireEvent.change(screen.getByTestId('filter-max-price'), { target: { value: '100' } });

    await act(async () => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByTestId('filters-error')).toHaveTextContent(
      /Minimum price cannot exceed maximum price/,
    );
    // Only the initial load call happened; no search call for the bad guard
    const searchCalls = (client.get as any).mock.calls.filter(
      (args: any[]) => String(args[0]).startsWith('/events/search'),
    );
    expect(searchCalls).toEqual([]);
    vi.useRealTimers();
  });

  it('shows the empty state with Clear filters', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('events-empty')).toBeInTheDocument());

    expect(screen.getByTestId('events-count')).toHaveTextContent('Showing 0 events');
    fireEvent.click(screen.getByTestId('clear-filters'));
    await waitFor(() => expect(client.get).toHaveBeenLastCalledWith('/events'));
  });

  it('shows the backend error with a Retry button', async () => {
    const err = { statusCode: 500, message: 'Upstream failure', error: 'InternalServerError' };
    (client.get as any).mockRejectedValueOnce(err);

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('events-error')).toHaveTextContent('Upstream failure'));
    expect(screen.getByTestId('retry')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('retry'));
    await waitFor(() => expect(client.get).toHaveBeenLastCalledWith('/events'));
  });

  it('sorts by price client-side without refetching', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [
        eventFixture({ id: 'e1', name: 'Pricy', price: 999 }),
        eventFixture({ id: 'e2', name: 'Cheap', price: 50 }),
        eventFixture({ id: 'e3', name: 'Mid', price: 500 }),
      ],
    });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    const cards = () => screen.getAllByTestId(/^event-card-/).map((c) =>
      c.getAttribute('data-testid')!,
    );
    expect(cards()).toEqual(['event-card-e1', 'event-card-e2', 'event-card-e3']);

    fireEvent.click(screen.getByTestId('sort-price-low-high'));
    await waitFor(() => expect(cards()).toEqual(['event-card-e2', 'event-card-e3', 'event-card-e1']));
    expect(client.get).toHaveBeenCalledTimes(1); // client-side sort, no refetch
  });

  it('Book Now navigates to the event details page', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });

    renderExplore();
    await waitFor(() => screen.getByTestId('book-btn-e1'));
    fireEvent.click(screen.getByTestId('book-btn-e1'));
    expect(navigateMock).toHaveBeenCalledWith('/events/e1');
  });

  it('treats a past event as Started and disables booking', async () => {
    (client.get as any).mockResolvedValueOnce({
      data: [eventFixture({ id: 'e9', dateTime: '2020-01-01T10:00:00.000Z' })],
    });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('event-card-e9')).toBeInTheDocument());
    expect(screen.getByTestId('event-card-e9')).toHaveTextContent('Started');
    expect(screen.queryByTestId('book-btn-e9')).toBeNull();
  });

  it('wraps the page in <main className="w-full">', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });

    renderExplore();

    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());
    expect(document.querySelector('main')).toHaveClass('w-full');
  });

  it('loads events under React StrictMode instead of staying stuck on skeletons', async () => {
    // StrictMode runs an effect's cleanup and then the effect again while the
    // component stays mounted. The mounted guard is only ever flipped to
    // `false`, so once the cleanup ran, every later runSearch bails and the
    // page stays on skeletons forever. MemoryRouter suppresses the StrictMode
    // re-run in this environment, so the router hooks are stubbed directly.
    (client.get as any).mockResolvedValue({ data: [eventFixture()] });

    render(<StrictMode><ExplorePage /></StrictMode>);

    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());
  });

  it('keeps filter input mounted and results visible while a re-search debounces', async () => {
    (client.get as any).mockResolvedValue({ data: [eventFixture()] });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    const nameInput = screen.getByTestId('filter-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'rock' } });
    expect(nameInput.value).toBe('rock'); // controlled input stays usable after the re-render

    // Let the 400 ms debounce fire, wrapped in act so the re-search state
    // update is flushed like a user-visible update.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });

    // Bug (c): without the fix, full-page skeletons reappear and unmount the input.
    expect(screen.queryByTestId('filter-name')).not.toBeNull();
    expect(screen.getByTestId('event-card-e1')).toBeInTheDocument();
    expect(screen.queryByTestId('skeleton')).toBeNull();
  });

  it('re-renders on clock ticks so an event that starts shows "Started"', async () => {
    vi.useFakeTimers();

    const now = new Date('2026-12-20T18:50:00.000Z');
    vi.setSystemTime(now);
    const startsAt = new Date(now.getTime() + 10 * 60_000).toISOString(); // 19:00

    (client.get as any).mockResolvedValueOnce({
      data: [eventFixture({ id: 'e1', dateTime: startsAt })],
    });

    renderExplore();
    await act(async () => {}); // flush initial-load state updates

    expect(screen.getByTestId('book-btn-e1')).toBeInTheDocument();
    expect(screen.queryByTestId(`started-e1`)).toBeNull();

    // Tick once: still before the start time, nothing changes.
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(screen.getByTestId('book-btn-e1')).toBeInTheDocument();

    // Jump the clock past the start time and tick again.
    vi.setSystemTime(new Date(now.getTime() + 20 * 60_000)); // 19:10
    await act(async () => { vi.advanceTimersByTime(30_000); });

    expect(screen.getByTestId(`started-e1`)).toBeInTheDocument();
    expect(screen.queryByTestId('book-btn-e1')).toBeNull();

    vi.useRealTimers();
  });

  it('applies grid in grid view and flex (not both) in list view', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });

    renderExplore();
    await waitFor(() => expect(screen.getByTestId('event-card-e1')).toBeInTheDocument());

    const gridContainer = screen.getByTestId('event-card-e1').parentElement as HTMLElement;
    expect(gridContainer.classList.contains('grid')).toBe(true);
    expect(gridContainer.classList.contains('flex')).toBe(false);

    fireEvent.click(screen.getByTestId('view-list'));
    const listContainer = screen.getByTestId('event-card-e1').parentElement as HTMLElement;
    expect(listContainer.classList.contains('flex')).toBe(true);
    expect(listContainer.classList.contains('grid')).toBe(false);
  });
});
