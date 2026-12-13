/**
 * Builds the query string for GET /api/events/search from the Explore
 * filter bar. Empty values ('', undefined, 'All' category) are omitted so
 * an empty filter set yields an empty query — the page then calls GET /events
 * instead.
 *
 * Prices are sent as numbers (rupees); dates as YYYY-MM-DD.
 */
export type SearchFilters = {
  name?: string;
  venue?: string;
  category?: string; // 'All' means no category filter
  from?: string | Date;
  to?: string | Date;
  minPrice?: number;
  maxPrice?: number;
};

function formatDate(value: string | Date): string {
  if (typeof value === 'string') {
    return value; // caller already normalised to YYYY-MM-DD
  }
  const d = new Date(value);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local calendar date as YYYY-MM-DD (today, in the browser's time zone). */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildSearchQuery(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams();

  const set = (key: string, value: string | number | undefined): void => {
    if (value === undefined || value === '' || value === 'All') return;
    params.set(key, String(value));
  };

  set('name', filters.name);
  set('venue', filters.venue);
  set('category', filters.category);

  if (filters.from) params.set('from', formatDate(filters.from));
  if (filters.to) params.set('to', formatDate(filters.to));

  set('minPrice', filters.minPrice);
  set('maxPrice', filters.maxPrice);

  return params;
}
