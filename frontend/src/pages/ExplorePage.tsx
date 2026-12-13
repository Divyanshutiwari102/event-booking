import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import client from '../api/client';
import { buildSearchQuery, localDateString } from '../utils/build-search-query';
import { formatMoney, formatEventDate } from '../utils/format';
import { seatStatus } from '../utils/seats';
import { CategoryImage, imageForEventCode } from '../components/CategoryImage';

const DEBOUNCE_MS = 400;

const CATEGORY_BADGE: Record<string, string> = {
  concert: 'border-purple-500/50 bg-purple-900/20 text-purple-400',
  conference: 'border-blue-500/50 bg-blue-900/20 text-blue-400',
  sports: 'border-green-500/50 bg-green-900/20 text-green-400',
  theatre: 'border-rose-500/50 bg-rose-900/20 text-rose-400',
};

const SORTS = [
  { value: 'date' as const, label: 'Date soonest', testid: 'sort-date-soonest' },
  { value: 'price-asc' as const, label: 'Price low→high', testid: 'sort-price-low-high' },
  { value: 'price-desc' as const, label: 'Price high→low', testid: 'sort-price-high-low' },
];

const PRESETS = [
  { value: 'any' as const, label: 'Any Upcoming Date', testid: 'date-preset-any' },
  { value: 'today' as const, label: 'Today', testid: 'date-preset-today' },
  { value: 'next7' as const, label: 'Next 7 days', testid: 'date-preset-next7' },
  { value: 'next30' as const, label: 'Next 30 days', testid: 'date-preset-next30' },
];

type FilterState = {
  name: string;
  venue: string;
  category: string;
  preset: 'any' | 'today' | 'next7' | 'next30';
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
};

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}

function parseFilters(query: URLSearchParams): FilterState {
  return {
    name: query.get('name') ?? '',
    venue: query.get('venue') ?? '',
    category: (query.get('category') ?? 'All') as FilterState['category'],
    preset: (query.get('preset') as FilterState['preset'] ?? 'any'),
    from: query.get('from') ?? '',
    to: query.get('to') ?? '',
    minPrice: query.get('minPrice') ?? '',
    maxPrice: query.get('maxPrice') ?? '',
  };
}

function presetDates(
  preset: FilterState['preset'],
  from: string,
  to: string,
): { from: string; to: string } {
  const now = new Date();
  if (preset === 'today') {
    return { from: localDateString(now), to: localDateString(now) };
  }
  if (preset === 'next7') {
    return { from: localDateString(now), to: localDateString(new Date(now.getTime() + 7 * 86400 * 1000)) };
  }
  if (preset === 'next30') {
    return { from: localDateString(now), to: localDateString(new Date(now.getTime() + 30 * 86400 * 1000)) };
  }
  return { from, to };
}

function sortEvents(events: Event[], sort: FilterState['category'] extends never ? never : 'date' | 'price-asc' | 'price-desc'): Event[] {
  const sorted = [...events];
  if (sort === 'price-asc') return sorted.sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') return sorted.sort((a, b) => b.price - a.price);
  return sorted.sort((a, b) => a.dateTime.localeCompare(b.dateTime));
}

type SortBy = 'date' | 'price-asc' | 'price-desc';

/**
 * Explore events page (/events).
 * Lists upcoming events with GET /events, or GET /events/search with the
 * debounced filter query (400ms). Filters also sync to the URL so results
 * are shareable. Client-side sorting; server does name/venue/category/date/
 * price-range filtering.
 */
export function ExplorePage() {
  const [query, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<FilterState>(() => parseFilters(query));
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortBy>('date');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [now, setNow] = useState(new Date());

  // Re-evaluate "Started" status (has the event started?) every 30 seconds.
  // useState (not useRef) so each tick re-renders the cards and flips
  // "Book Now" to "Started" once the event start time passes.
  useEffect(() => {
    const timer = setInterval(() => { setNow(new Date()); }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const mounted = useRef(true);
  const firstSearch = useRef(true);

  const { path, qs } = useMemo(() => {
    const { from, to } = presetDates(filters.preset, filters.from, filters.to);
    const params = buildSearchQuery({
      name: filters.name,
      venue: filters.venue,
      category: filters.category === 'All' ? undefined : filters.category,
      from: from || undefined,
      to: to || undefined,
      minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
      maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
    });
    const queryString = params.toString();
    return {
      path: queryString ? '/events/search' : '/events',
      qs: queryString,
    };
  }, [filters]);

  const searchUrl = `${path}${qs ? `?${qs}` : ''}`;

  const guardMessage = useMemo(() => {
    const min = Number(filters.minPrice);
    const max = Number(filters.maxPrice);
    if (filters.minPrice && filters.maxPrice && min > max) {
      return 'Minimum price cannot exceed maximum price.';
    }
    if (filters.from && filters.to && filters.from > filters.to) {
      return 'From date cannot be after To date.';
    }
    return null;
  }, [filters]);

  // Keep the URL in sync with the filters (replace, no history noise).
  // Update only the query string via setSearchParams so the browser path
  // stays /events — never build a path from the API route (/events/search),
  // which would match /events/:id and render "This event is not available."
  useEffect(() => {
    if (guardMessage) return;
    setSearchParams(qs ? qs : '', { replace: true });
  }, [path, qs, guardMessage]);

  const runSearch = useCallback(async () => {
    if (guardMessage) {
      setEvents([]);
      setLoading(false);
      return;
    }
    setError(null);
    // Only the initial mount shows full-page skeletons; re-searches keep the
    // current results on screen so filter inputs stay mounted and focused.
    if (firstSearch.current) setLoading(true);
    try {
      const { data } = await client.get<Event[]>(searchUrl);
      if (!mounted.current) return;
      setEvents(data);
      setLoading(false);
      firstSearch.current = false;
    } catch (err: unknown) {
      if (!mounted.current) return;
      setError((err as { message?: string })?.message ?? 'Failed to load events.');
      setEvents([]);
      setLoading(false);
    }
  }, [searchUrl, guardMessage]);

  const initial = useRef(true);

  const debouncedRun = useMemo(() => {
    const d = debounce(runSearch, DEBOUNCE_MS);
    return d;
  }, [runSearch]);

  // Load immediately on mount; debounce subsequent filter-driven re-searches by 400ms.
  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      runSearch();
      return;
    }
    debouncedRun();
    return () => debouncedRun.cancel();
  }, [filters, debouncedRun]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const ordered = useMemo(() => sortEvents(events, sort), [events, sort]);

  const started = (dateTime: string) => new Date(dateTime).getTime() <= now.getTime();

  const setFilter = (key: keyof FilterState, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-evt-bg w-full p-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-evt-text mb-6">Explore Events</h1>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} data-testid="skeleton" className="h-64 rounded-card bg-evt-raised pulse" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-evt-bg w-full p-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-2xl font-bold text-evt-text mb-6">Explore Events</h1>
          <p data-testid="events-error" className="text-red-400">
            {error}
          </p>
          <button
            data-testid="retry"
            className="mt-3 px-3 py-1.5 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700"
            onClick={() => {
              debouncedRun.cancel();
              runSearch();
            }}
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-evt-bg w-full p-4">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold text-evt-text mb-6">Explore Events</h1>
        <section
          data-testid="filters-card"
          className="mb-8 rounded-card border border-evt-border bg-evt-surface p-6 shadow-card"
        >
          <h2 className="text-sm font-semibold text-evt-text mb-4">Filters</h2>

          <div className="grid gap-4 md:grid-cols-12">
            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Event name</label>
              <input
                data-testid="filter-name"
                value={filters.name}
                onChange={(e) => setFilter('name', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary focus:border-evt-primary outline-none"
              />
            </div>
            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Venue or city</label>
              <input
                data-testid="filter-venue"
                value={filters.venue}
                onChange={(e) => setFilter('venue', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary focus:border-evt-primary outline-none"
              />
            </div>
            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Category</label>
              <div className="flex flex-wrap gap-2">
                {['All', 'Concert', 'Conference', 'Sports', 'Theatre'].map((label) => {
                  const value = label === 'All' ? 'All' : label.toLowerCase();
                  return (
                    <button
                      key={label}
                      data-testid={`category-chip-${value}`}
                      onClick={() => setFilter('category', value)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-evt-primary focus:ring-offset-0 ${
                        filters.category === value
                          ? 'bg-evt-primary text-white border-evt-primary'
                          : 'bg-evt-surface text-evt-secondary border-evt-border hover:bg-evt-input'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Date range</label>
              <div className="space-y-2">
                {PRESETS.map((p) => (
                  <label
                    key={p.value}
                    className="flex items-center gap-2 text-sm cursor-pointer text-evt-secondary"
                  >
                    <input
                      data-testid={`date-preset-${p.value}`}
                      type="radio"
                      checked={filters.preset === p.value}
                      onChange={() => setFilter('preset', p.value)}
                      className="form-radio text-evt-accent"
                    />
                    {p.label}
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <input
                  data-testid="filter-from"
                  type="date"
                  value={filters.from}
                  onChange={(e) => setFilter('from', e.target.value)}
                  className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                  style={{ colorScheme: 'dark' }}
                />
                <input
                  data-testid="filter-to"
                  type="date"
                  value={filters.to}
                  onChange={(e) => setFilter('to', e.target.value)}
                  className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                  style={{ colorScheme: 'dark' }}
                />
              </div>
            </div>

            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Price (₹)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  data-testid="filter-min-price"
                  type="number"
                  value={filters.minPrice}
                  onChange={(e) => setFilter('minPrice', e.target.value)}
                  className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                />
                <input
                  data-testid="filter-max-price"
                  type="number"
                  value={filters.maxPrice}
                  onChange={(e) => setFilter('maxPrice', e.target.value)}
                  className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-4 space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Sort by</label>
              <div className="space-y-1">
                {SORTS.map((s) => (
                  <button
                    key={s.value}
                    data-testid={s.testid}
                    onClick={() => setSort(s.value)}
                    className={`w-full text-left rounded-md border px-3 py-1.5 text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-evt-primary ${
                      sort === s.value
                        ? 'bg-gradient-to-r from-evt-primary to-evt-primary-hover text-white border-evt-primary'
                        : 'bg-evt-surface text-evt-secondary border-evt-border hover:bg-evt-input'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <div className="flex flex-wrap items-end gap-2">
                <button
                  data-testid="view-grid"
                  onClick={() => setView('grid')}
                  className={`rounded-md border px-2 py-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-evt-primary ${
                    view === 'grid' ? 'bg-evt-primary text-white border-evt-primary' : 'bg-evt-surface text-evt-secondary border-evt-border hover:bg-evt-input'
                  }`}
                >
                  Grid
                </button>
                <button
                  data-testid="view-list"
                  onClick={() => setView('list')}
                  className={`rounded-md border px-2 py-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-evt-primary ${
                    view === 'list' ? 'bg-evt-primary text-white border-evt-primary' : 'bg-evt-surface text-evt-secondary border-evt-border hover:bg-evt-input'
                  }`}
                >
                  List
                </button>
                {filters.name || filters.venue || filters.category !== 'All' ||
                filters.preset !== 'any' || filters.from || filters.to ||
                filters.minPrice || filters.maxPrice ? (
                  <button
                    data-testid="clear-filters"
                    onClick={() => setFilters({ name: '', venue: '', category: 'All', preset: 'any', from: '', to: '', minPrice: '', maxPrice: '' })}
                    className="text-xs text-evt-accent hover:underline"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {guardMessage && (
          <p data-testid="filters-error" className="mb-4 text-sm text-red-400 bg-red-900/20 rounded-md border border-red-900/50 p-3">
            {guardMessage}
          </p>
        )}
        <p data-testid="events-count" className="text-evt-secondary mb-6">
          Showing {ordered.length} events
        </p>

        <div
          className={
            view === 'list'
              ? 'flex flex-col gap-4'
              : 'grid gap-4 md:grid-cols-2 lg:grid-cols-3'
          }
        >
          {ordered.map((event) => {
            const seats = seatStatus(event.seatsAvailable);
            const isStarted = started(event.dateTime);
            const disabled = isStarted || event.seatsAvailable === 0;
            const badgeClass = CATEGORY_BADGE[event.category] ?? 'border border-evt-border bg-evt-surface text-evt-secondary';

            return (
              <div
                key={event.id}
                data-testid={`event-card-${event.id}`}
                className={`rounded-xl border border-evt-border bg-evt-surface p-4 shadow-card ${
                  view === 'list' ? 'flex flex-col md:flex-row md:items-center md:gap-4' : ''
                }`}
              >
                <CategoryImage
                  category={event.category}
                  alt={event.name}
                  src={imageForEventCode(event.eventCode, event.category)}
                  className="mb-3"
                  testid={`event-image-${event.id}`}
                />
                <div className="h-1 w-full rounded-t-card bg-gradient-to-r from-evt-primary to-evt-accent mb-3" />
                <div className="flex flex-col gap-2">
                  <span
                    data-testid={`category-badge-${event.id}`}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${badgeClass}`}
                  >
                    {event.category}
                  </span>
                  <h3 className="font-semibold text-evt-text">{event.name}</h3>
                  <p className="text-evt-secondary">{event.venue}</p>
                  <p className="text-evt-muted text-sm">{formatEventDate(event.dateTime)}</p>
                  <p
                    data-testid={`seats-${event.id}`}
                    className={`font-semibold ${seats.colorClass}`}
                  >
                    {seats.label}
                  </p>
                  <p className="font-mono text-evt-accent">{formatMoney(event.price)}</p>
                </div>
                <div className="mt-3 md:mt-0">
                  {isStarted ? (
                    <span className="text-sm text-red-400" data-testid={`started-${event.id}`}>
                      Started
                    </span>
                  ) : disabled ? (
                    <button
                      data-testid={`book-btn-${event.id}`}
                      disabled
                      className="w-full py-2 rounded-md bg-evt-border/50 text-evt-muted font-medium cursor-not-allowed"
                    >
                      Sold Out
                    </button>
                  ) : (
                    <button
                      data-testid={`book-btn-${event.id}`}
                      onClick={() => navigate(`/events/${event.id}`)}
                      className="w-full py-2 rounded-md font-medium text-white transition-colors shadow-lg disabled:bg-evt-border/50 disabled:text-evt-muted disabled:cursor-not-allowed bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
                    >
                      Book Now
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {ordered.length === 0 && !guardMessage && !error && (
            <p data-testid="events-empty" className="text-evt-secondary text-center pt-8">
              No events match your filters.{' '}
              <button
                data-testid="clear-filters"
                onClick={() =>
                  setFilters({
                    name: '',
                    venue: '',
                    category: 'All',
                    preset: 'any',
                    from: '',
                    to: '',
                    minPrice: '',
                    maxPrice: '',
                  })
                }
                className="text-evt-accent hover:underline font-medium"
              >
                Clear filters
              </button>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function debounce(fn: () => void, wait: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const d = () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, wait);
  };
  d.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return d;
}
