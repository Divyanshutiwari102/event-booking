import { describe, expect, it } from 'vitest';
import { buildSearchQuery, localDateString } from './build-search-query';

describe('buildSearchQuery', () => {
  it('returns an empty string when there are no filters (calls GET /events)', () => {
    expect(buildSearchQuery({}).toString()).toBe('');
    expect(buildSearchQuery({ name: '', category: 'All' }).toString()).toBe('');
  });

  it('omits empty values', () => {
    const params = buildSearchQuery({
      name: 'Jazz Night',
      venue: '',
      category: 'All',
      minPrice: undefined,
      maxPrice: undefined,
    });
    expect([...params.entries()]).toEqual([['name', 'Jazz Night']]);
  });

  it('sends prices as numbers, not strings', () => {
    const params = buildSearchQuery({ minPrice: 100, maxPrice: 500 });
    expect([...params.entries()]).toEqual([
      ['minPrice', '100'],
      ['maxPrice', '500'],
    ]);
    expect(typeof buildSearchQuery({ minPrice: 0 }).get('minPrice')).toBe('string');
  });

  it('formats dates as YYYY-MM-DD', () => {
    const params = buildSearchQuery({
      from: new Date('2026-12-01T10:00:00.000Z'),
      to: new Date('2026-12-31T18:00:00.000Z'),
    });
    expect([...params.entries()]).toEqual([
      ['from', '2026-12-01'],
      ['to', '2026-12-31'],
    ]);
  });

  it('accepts date strings already in YYYY-MM-DD form', () => {
    const params = buildSearchQuery({ from: '2026-12-01', to: '2026-12-31' });
    expect(params.get('from')).toBe('2026-12-01');
    expect(params.get('to')).toBe('2026-12-31');
  });
});

describe('localDateString', () => {
  it('returns today as YYYY-MM-DD in the local time zone', () => {
    const today = new Date();
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(localDateString(today)).toBe(expected);
  });

  it('defaults to the current date when no argument is given', () => {
    const out = localDateString();
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('uses the local calendar date (not the UTC date)', () => {
    // 2026-12-13T00:30:00Z is still 2026-12-12 in time zones behind UTC.
    const d = new Date(Date.UTC(2026, 11, 13, 0, 30, 0));
    const out = localDateString(d);
    const local = new Date(d);
    const expected = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
    expect(out).toBe(expected);
  });
});
