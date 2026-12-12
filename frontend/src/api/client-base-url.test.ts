import { describe, expect, it, vi } from 'vitest';
import client from './client';

/**
 * client.ts is the REAL axios instance used by the pages (EventsPage.test.tsx
 * mocks it out). Its baseURL is http://localhost:3000/api, so a page-level
 * request for /events must hit the full URL http://localhost:3000/api/events.
 * We assert this with a mocked HTTP adapter so no real request is made.
 */
describe('client base URL resolution (real client, mocked adapter)', () => {
  it('resolves GET /events and POST /events/:id/book to the full baseURL-qualified URLs', async () => {
    const adapter = vi.fn().mockResolvedValue({
      data: [],
      status: 200,
      statusText: 'OK',
      headers: {},
    });

    await client.get('/events', { adapter });
    await client.post('/events/e1/book', { tickets: 1 }, { adapter });

    expect(adapter).toHaveBeenCalledTimes(2);
    const urls = adapter.mock.calls.map(([config]) => `${config.baseURL}${config.url}`);
    expect(urls).toEqual([
      'http://localhost:3000/api/events',
      'http://localhost:3000/api/events/e1/book',
    ]);
  });
});
