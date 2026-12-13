import { PrismaClient } from '@prisma/client';
import { SEED_EVENTS, seedEvents } from '../prisma/seed';

/**
 * Unit test for the seed logic. Prisma is mocked so no database is involved;
 * the real seed is run against the DEV database separately (see seed.ts main).
 */
const mockEvent = {
  createMany: jest.fn(),
};
const mockPrisma = { event: mockEvent } as unknown as PrismaClient;

describe('seedEvents', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEvent.createMany.mockResolvedValue({ count: 6 } as never);
  });

  const adminId = 'admin-1';

  it('creates the 6 design events with EVT codes, prices stored as paise, and seats', async () => {
    await seedEvents(mockPrisma, adminId);

    expect(mockEvent.createMany).toHaveBeenCalledTimes(1);
    const arg = mockEvent.createMany.mock.calls[0][0];
    expect(arg.skipDuplicates).toBe(true);

    const data: any[] = arg.data;
    expect(data).toHaveLength(6);
    expect(data.map((d) => d.eventCode)).toEqual([
      'EVT-1042',
      'EVT-1043',
      'EVT-1044',
      'EVT-1045',
      'EVT-1046',
      'EVT-1047',
    ]);

    // Asserts code, name, venue, category, price and seats for all six design events.
    const expected = [
      { eventCode: 'EVT-1042', name: 'Midnight Resonance World Tour', venue: 'Madison Square Garden, New York, NY', category: 'concert', price: 129, seats: 48 },
      { eventCode: 'EVT-1043', name: 'Nexus AI & Cloud Summit 2026', venue: 'Moscone West, San Francisco, CA', category: 'conference', price: 299, seats: 112 },
      { eventCode: 'EVT-1044', name: 'T20 Champions Night Clash', venue: 'Melbourne Cricket Ground, Melbourne', category: 'sports', price: 85, seats: 14 },
      { eventCode: 'EVT-1045', name: 'Champions Derby: North vs South', venue: 'Wembley Stadium, London, UK', category: 'sports', price: 145, seats: 230 },
      { eventCode: 'EVT-1046', name: 'The Glass Symphony — Live on Stage', venue: 'Royal Lyceum Theatre, Edinburgh', category: 'theatre', price: 95, seats: 19 },
      { eventCode: 'EVT-1047', name: 'Neon Horizon Music Festival', venue: 'Red Rocks Amphitheatre, Morrison, CO', category: 'concert', price: 165, seats: 0 },
    ];

    expect(data).toHaveLength(expected.length);
    data.forEach((d, i) => {
      const exp = expected[i];
      expect(d.eventCode).toBe(exp.eventCode);
      expect(d.name).toBe(exp.name);
      expect(d.venue).toBe(exp.venue);
      expect(d.category).toBe(exp.category);
      // Prices are rupees in the design; stored as integer paise.
      expect(d.pricePaise).toBe(exp.price * 100);
      expect(d.seatsAvailable).toBe(exp.seats);
      expect(d.createdById).toBe(adminId);
    });
    // Categories are exactly the design's four; no comedy.
    const categories = [...new Set(data.map((d) => d.category))].sort();
    expect(categories).toEqual(['concert', 'conference', 'sports', 'theatre']);
  });

  it('is idempotent: running twice applies skipDuplicates and never duplicates', async () => {
    await seedEvents(mockPrisma, adminId);
    await seedEvents(mockPrisma, adminId);

    expect(mockEvent.createMany).toHaveBeenCalledTimes(2);
    for (const call of mockEvent.createMany.mock.calls) {
      expect(call[0].skipDuplicates).toBe(true);
    }
  });
});
