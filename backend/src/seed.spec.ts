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

describe('seedEvents: 12 Indian sample events', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEvent.createMany.mockResolvedValue({ count: 12 } as never);
  });

  const adminId = 'admin-1';

  const expected = [
    { eventCode: 'EVT-1042', name: 'Sufi Raga Night', venue: 'Jawaharlal Nehru Stadium, New Delhi', category: 'concert', price: 799, seats: 200, dayOffset: 10 },
    { eventCode: 'EVT-1043', name: 'Startup Bharat Summit 2026', venue: 'Hyderabad International Convention Centre, Hyderabad', category: 'conference', price: 1499, seats: 120, dayOffset: 18 },
    { eventCode: 'EVT-1044', name: 'Kabaddi City Clash', venue: 'Gachibowli Indoor Stadium, Hyderabad', category: 'sports', price: 599, seats: 15, dayOffset: 25 },
    { eventCode: 'EVT-1045', name: 'Bengaluru Rangotsava', venue: 'Ranga Shankara, Bengaluru', category: 'theatre', price: 499, seats: 130, dayOffset: 35 },
    { eventCode: 'EVT-1046', name: 'Mumbai Indie Fusion Nights', venue: 'Mahalaxmi Lawns, Mumbai', category: 'concert', price: 1299, seats: 300, dayOffset: 45 },
    { eventCode: 'EVT-1047', name: 'City Sprint 10K', venue: 'Nehru Park, New Delhi', category: 'sports', price: 299, seats: 0, dayOffset: 55 },
    { eventCode: 'EVT-1048', name: 'Pune Theatre Festival', venue: 'Tilak Smarak Mandir, Pune', category: 'theatre', price: 379, seats: 95, dayOffset: 65 },
    { eventCode: 'EVT-1049', name: 'Incubyte Craft Conf 2026 (sample)', venue: 'Convention Centre, Ahmedabad', category: 'conference', price: 999, seats: 150, dayOffset: 72 },
    { eventCode: 'EVT-1050', name: 'Goa Jazz by the Sea', venue: 'Agonda Beach Arena, Goa', category: 'concert', price: 999, seats: 88, dayOffset: 80 },
    { eventCode: 'EVT-1051', name: 'Ahmedabad Badminton Open', venue: 'FLAME Sports Arena, Ahmedabad', category: 'sports', price: 449, seats: 12, dayOffset: 85 },
    { eventCode: 'EVT-1052', name: 'Kolkata Monsoon Play', venue: 'Nandikar, Kolkata', category: 'theatre', price: 329, seats: 75, dayOffset: 88 },
    { eventCode: 'EVT-1053', name: 'Chennai Carnatic Evening', venue: 'Music Academy, Chennai', category: 'concert', price: 699, seats: 220, dayOffset: 90 },
  ] as const;

  it('creates the 12 Indian events EVT-1042..EVT-1053 with paise prices and seats', async () => {
    await seedEvents(mockPrisma, adminId);

    expect(mockEvent.createMany).toHaveBeenCalledTimes(1);
    const arg = mockEvent.createMany.mock.calls[0][0];
    expect(arg.skipDuplicates).toBe(true);

    const data: any[] = arg.data;
    expect(data).toHaveLength(12);
    expect(data.map((d) => d.eventCode)).toEqual(expected.map((e) => e.eventCode));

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
      // Each event is 7-90 days ahead of now.
      const daysAhead = (d.dateTime.getTime() - Date.now()) / 86400000;
      expect(daysAhead).toBeGreaterThanOrEqual(7);
      expect(daysAhead).toBeLessThanOrEqual(90);
    });

    // Venues are Indian cities only.
    const indianCities = ['New Delhi', 'Hyderabad', 'Bengaluru', 'Mumbai', 'Pune', 'Ahmedabad', 'Goa', 'Kolkata', 'Chennai'];
    for (const d of data) {
      const city = d.venue.split(',').slice(1).join(',').trim();
      expect(indianCities).toContain(city);
    }

    // Categories are exactly the four allowed; no comedy, no trademarks.
    const categories = [...new Set(data.map((d) => d.category))].sort();
    expect(categories).toEqual(['concert', 'conference', 'sports', 'theatre']);

    // Seat rules: mostly plentiful, exactly two under 20 (above 0), exactly one sold out.
    const zeroSeats = data.filter((d) => d.seatsAvailable === 0).length;
    const fewSeats = data.filter((d) => d.seatsAvailable > 0 && d.seatsAvailable < 20).length;
    expect(zeroSeats).toBe(1);
    expect(fewSeats).toBe(2);

    // The single designated sample event.
    const sample = data.find((d) => d.eventCode === 'EVT-1049');
    expect(sample.name).toBe('Incubyte Craft Conf 2026 (sample)');
    expect(sample.category).toBe('conference');
    expect(sample.venue).toBe('Convention Centre, Ahmedabad');
    expect(sample.pricePaise).toBe(99900);
    expect(sample.seatsAvailable).toBe(150);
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
