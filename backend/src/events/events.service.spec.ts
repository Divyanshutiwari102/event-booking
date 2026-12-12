import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ClockService } from '../common/clock/clock.service';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { SearchEventsDto } from './dto/search-event.dto';

/**
 Unit tests for EventsService. Prisma is mocked and ClockService is a fake
 whose "now" tests control, so no database is involved.
 */
class FakeClock extends ClockService {
  nowValue: Date;
  constructor(nowValue: Date) {
    super();
    this.nowValue = nowValue;
  }
  now(): Date {
    return this.nowValue;
  }
}

describe('EventsService', () => {
  let service: EventsService;
  let prisma: {
    event: {
      create: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    booking: { count: jest.Mock };
  };
  let clock: FakeClock;

  const now = new Date('2026-12-15T10:00:00Z');

  const baseCreateDto: CreateEventDto = {
    eventCode: 'CONCERT-001',
    name: 'Symphony Night',
    venue: 'Grand Hall',
    category: 'concert',
    dateTime: '2026-12-20T10:00:00Z',
    price: 1500,
    seatsAvailable: 100,
  };

  beforeEach(async () => {
    clock = new FakeClock(now);
    prisma = {
      event: {
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      booking: { count: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ClockService, useValue: clock },
      ],
    }).compile();

    service = module.get(EventsService);
  });

  describe('create', () => {
    it('stores price as paise and creates a future event', async () => {
      prisma.event.create.mockResolvedValue({ id: 'e-1', ...baseCreateDto } as never);

      await service.create(baseCreateDto, 'user-1');

      expect(prisma.event.create).toHaveBeenCalledWith({
        data: {
          eventCode: 'CONCERT-001',
          name: 'Symphony Night',
          venue: 'Grand Hall',
          category: 'concert',
          dateTime: '2026-12-20T10:00:00Z',
          pricePaise: 150000,
          seatsAvailable: 100,
          createdById: 'user-1',
        },
      });
    });

    it('rejects a dateTime that is not strictly in the future', async () => {
      await expect(
        service.create({ ...baseCreateDto, dateTime: now.toISOString() }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create(
          { ...baseCreateDto, dateTime: '2026-12-14T10:00:00Z' },
          'user-1',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.event.create).not.toHaveBeenCalled();
    });

    it('rethrows non-P2002 errors', async () => {
      prisma.event.create.mockRejectedValue(new Error('disk full'));
      await expect(service.create(baseCreateDto, 'user-1')).rejects.toThrow(
        'disk full',
      );
    });

    it('converts a duplicate eventCode (P2002 by error.code) to 409', async () => {
      prisma.event.create.mockRejectedValue({ code: 'P2002' } as never);
      await expect(service.create(baseCreateDto, 'user-1')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('findAll', () => {
    it('returns only upcoming events ordered by dateTime ascending', async () => {
      const past = { id: 'e-1', dateTime: new Date('2026-12-10T10:00:00Z') };
      const nowEvent = { id: 'e-2', dateTime: new Date('2026-12-15T10:00:00Z') };
      const future = { id: 'e-3', dateTime: new Date('2026-12-20T10:00:00Z') };
      // The service passes the upcoming filter and ordering straight to
      // Prisma; Prisma applies them. Assert the query arguments, not the
      // mock's own output (the mock must not decide what is "upcoming").
      prisma.event.findMany.mockResolvedValue([future] as never);

      await service.findAll();

      expect(prisma.event.findMany).toHaveBeenCalledWith({
        where: { dateTime: { gte: now } },
        orderBy: { dateTime: 'asc' },
      });
    });
  });

  describe('search', () => {
    it('returns upcoming events matching every filter (AND)', async () => {
      prisma.event.findMany.mockImplementation((args: any) =>
        Promise.resolve([args]),
      ) as never;

      const dto: SearchEventsDto = {
        name: 'rock',
        venue: 'arena',
        category: 'Concert',
        from: '2026-12-14',
        to: '2026-12-21',
        minPrice: 10,
        maxPrice: 20,
      };
      await service.search(dto);

      const where = prisma.event.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({ dateTime: { gte: now } });
      expect(where.AND).toContainEqual({
        name: { contains: 'rock', mode: 'insensitive' },
      });
      expect(where.AND).toContainEqual({
        venue: { contains: 'arena', mode: 'insensitive' },
      });
      // category matches case-insensitively and exactly.
      expect(where.AND).toContainEqual({
        category: { equals: 'Concert', mode: 'insensitive' },
      });
      // date-only strings become UTC day boundaries (inclusive).
      expect(where.AND).toContainEqual({
        dateTime: { gte: new Date(Date.UTC(2026, 11, 14)) },
      });
      expect(where.AND).toContainEqual({
        dateTime: { lte: new Date(Date.UTC(2026, 11, 21, 23, 59, 59, 999)) },
      });
      expect(where.AND).toContainEqual({ pricePaise: { gte: 1000 } });
      expect(where.AND).toContainEqual({ pricePaise: { lte: 2000 } });
    });

    it('rejects from after to with 400', async () => {
      await expect(
        service.search({ from: '2026-12-21', to: '2026-12-14' } as SearchEventsDto),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.event.findMany).not.toHaveBeenCalled();
    });

    it('rejects minPrice greater than maxPrice with 400', async () => {
      await expect(
        service.search({ minPrice: 50, maxPrice: 10 } as SearchEventsDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an invalid date with 400', async () => {
      await expect(
        service.search({ from: 'not-a-date' } as SearchEventsDto),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('rejects a past dateTime with 400', async () => {
      await expect(
        service.update('e-1', { dateTime: '2026-12-01T10:00:00Z' } as UpdateEventDto),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.event.update).not.toHaveBeenCalled();
    });

    it('stores price as paise', async () => {
      prisma.event.update.mockResolvedValue({ id: 'e-1' } as never);
      await service.update('e-1', { price: 12.5 } as UpdateEventDto);
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'e-1' },
        data: { pricePaise: 1250 },
      });
    });

    it('returns 404 for an unknown event (P2025 by error.code)', async () => {
      prisma.event.update.mockRejectedValue({ code: 'P2025' } as never);
      await expect(
        service.update('e-1', { name: 'X' } as UpdateEventDto),
      ).rejects.toThrow(NotFoundException);
    });

    it('converts a duplicate eventCode (P2002 by error.code) to 409', async () => {
      prisma.event.update.mockRejectedValue({ code: 'P2002' } as never);
      await expect(
        service.update('e-1', { eventCode: 'DUP' } as UpdateEventDto),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('returns 409 when the event has any booking', async () => {
      prisma.booking.count.mockResolvedValue(3 as never);
      await expect(service.remove('e-1')).rejects.toThrow(ConflictException);
      expect(prisma.event.delete).not.toHaveBeenCalled();
    });

    it('deletes when there are no bookings', async () => {
      prisma.booking.count.mockResolvedValue(0 as never);
      await service.remove('e-1');
      expect(prisma.event.delete).toHaveBeenCalledWith({ where: { id: 'e-1' } });
    });

    it('returns 404 for an unknown event (P2025 by error.code)', async () => {
      prisma.booking.count.mockResolvedValue(0 as never);
      prisma.event.delete.mockRejectedValue({ code: 'P2025' } as never);
      await expect(service.remove('e-1')).rejects.toThrow(NotFoundException);
    });
  });
});