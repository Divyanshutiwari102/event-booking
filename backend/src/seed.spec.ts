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
    // Prices are rupees in the design; stored as integer paise.
    expect(data.map((d) => d.pricePaise)).toEqual([12900, 29900, 8500, 14500, 9500, 16500]);
    expect(data.map((d) => d.seatsAvailable)).toEqual([48, 112, 14, 230, 19, 0]);
    expect(data.every((d) => d.createdById === adminId)).toBe(true);
    // Categories are exactly the design's four; no comedy.
    const categories = [...new Set(data.map((d) => d.category))].sort();
    expect(categories).toEqual(['concert', 'conference', 'sports', 'theatre']);
    expect(SEED_EVENTS.map((e) => e.category).every((c) =>
      ['concert', 'conference', 'sports', 'theatre'].includes(c),
    )).toBe(true);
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
