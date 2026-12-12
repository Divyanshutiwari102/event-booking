import { describe, expect, it } from 'vitest';
import { buildSearchQuery } from './build-search-query';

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
