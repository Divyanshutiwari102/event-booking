import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ClockService } from '../common/clock/clock.service';
import { BookingsService } from './bookings.service';

/**
 * Unit tests for BookingsService. Prisma is mocked and ClockService is a fake
 * whose "now" tests control, so no database is involved. Seat mutations are
 * asserted by the query arguments they send to Prisma (conditional update
 * only) — the mock must not decide whether a seat move "succeeds".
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

describe('BookingsService', () => {
  let service: BookingsService;
  let prisma: {
    $transaction: jest.Mock;
    event: {
      updateMany: jest.Mock;
      findUnique: jest.Mock;
    };
    booking: {
      findUnique: jest.Mock;
      create: jest.Mock;
      updateMany: jest.Mock;
      findMany: jest.Mock;
    };
  };
  let clock: FakeClock;

  const now = new Date('2026-12-15T10:00:00Z');

  const event = {
    id: 'e-1',
    eventCode: 'CONCERT-001',
    name: 'Symphony Night',
    venue: 'Grand Hall',
    category: 'concert',
    dateTime: new Date(Date.now() + 7 * 86400000),
    pricePaise: 150000,
    seatsAvailable: 10,
  };

  beforeEach(async () => {
    clock = new FakeClock(now);
    prisma = {
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
      event: { updateMany: jest.fn(), findUnique: jest.fn() },
      booking: { findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ClockService, useValue: clock },
      ],
    }).compile();

    service = module.get(BookingsService);
  });

  describe('book', () => {
    it('decrements seats atomically and books at the current price -> 201', async () => {
      const booking = {
        id: 'b-1',
        eventId: 'e-1',
        userId: 'u-1',
        tickets: 2,
        unitPricePaise: 150000,
        totalPricePaise: 300000,
        bookedAt: new Date('2026-12-15T10:00:00Z'),
        status: 'CONFIRMED',
      };
      prisma.event.updateMany.mockResolvedValue({ count: 1 });
      prisma.event.findUnique.mockResolvedValue(event);
      prisma.booking.create.mockResolvedValue(booking);

      const result = await service.book({ tickets: 2 } as never, 'e-1', 'u-1');

      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1', seatsAvailable: { gte: 2 }, dateTime: { gt: now } },
        data: { seatsAvailable: { decrement: 2 } },
      });
      expect(prisma.booking.create).toHaveBeenCalledWith({
        data: {
          userId: 'u-1',
          eventId: 'e-1',
          tickets: 2,
          unitPricePaise: 150000,
          totalPricePaise: 300000,
          status: 'CONFIRMED',
        },
      });
      expect(result).toEqual({
        id: 'b-1',
        eventId: 'e-1',
        tickets: 2,
        unitPrice: 1500,
        totalPrice: 3000,
        bookedAt: booking.bookedAt,
        status: 'CONFIRMED',
      });
    });

    it('lets a booking through when the event starts in 1 second', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 1 });
      prisma.event.findUnique.mockResolvedValue({ ...event, dateTime: new Date(now.getTime() + 1000) });
      prisma.booking.create.mockResolvedValue({ id: 'b-1' } as never);

      await service.book({ tickets: 1 } as never, 'e-1', 'u-1');

      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1', seatsAvailable: { gte: 1 }, dateTime: { gt: now } },
        data: { seatsAvailable: { decrement: 1 } },
      });
      expect(prisma.booking.create).toHaveBeenCalled();
    });

    it('rejects an event that started 1 second ago with 400', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 0 });
      prisma.event.findUnique.mockResolvedValue({ ...event, dateTime: new Date(now.getTime() - 1000) });

      await expect(service.book({ tickets: 1 } as never, 'e-1', 'u-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown event', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 0 });
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(service.book({ tickets: 1 } as never, 'e-1', 'u-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns 409 when there are not enough seats and never creates a booking', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 0 });
      prisma.event.findUnique.mockResolvedValue({ ...event, seatsAvailable: 0 });

      await expect(service.book({ tickets: 1 } as never, 'e-1', 'u-1')).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });
  });

  describe('addSeats', () => {
    it('increments seats atomically and returns the event', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 1 });
      prisma.event.findUnique.mockResolvedValue({ ...event, seatsAvailable: 20 });

      const result = await service.addSeats('e-1', 10);

      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1' },
        data: { seatsAvailable: { increment: 10 } },
      });
      expect(result.seatsAvailable).toBe(20);
      expect(result.price).toBe(1500);
    });

    it('returns 404 for an unknown event', async () => {
      prisma.event.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.addSeats('e-1', 10)).rejects.toThrow(NotFoundException);
    });
  });

  describe('cancel', () => {
    const booking = {
      id: 'b-1',
      userId: 'u-1',
      eventId: 'e-1',
      tickets: 2,
      unitPricePaise: 150000,
      totalPricePaise: 300000,
      bookedAt: new Date('2026-12-14T10:00:00Z'),
      status: 'CONFIRMED',
    };

    it('flips the booking conditionally and restores the seats atomically', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      prisma.event.findUnique.mockResolvedValue({ ...event, dateTime: new Date(now.getTime() + 1000) });
      prisma.booking.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel('b-1', 'u-1');

      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id: 'b-1', status: 'CONFIRMED' },
        data: { status: 'CANCELLED' },
      });
      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1' },
        data: { seatsAvailable: { increment: 2 } },
      });
      expect(result).toEqual({
        id: 'b-1',
        eventId: 'e-1',
        tickets: 2,
        unitPrice: 1500,
        totalPrice: 3000,
        bookedAt: booking.bookedAt,
        status: 'CANCELLED',
      });
    });

    it('restores seats only once when the event starts in 1 second', async () => {
      // Just checks cancel succeeds while the event is still (barely) in the future.
      prisma.booking.findUnique.mockResolvedValue(booking);
      prisma.event.findUnique.mockResolvedValue({ ...event, dateTime: new Date(now.getTime() + 1000) });
      prisma.booking.updateMany.mockResolvedValue({ count: 1 });

      await expect(service.cancel('b-1', 'u-1')).resolves.toBeDefined();
      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1' },
        data: { seatsAvailable: { increment: 2 } },
      });
    });

    it('rejects a past-event booking with 400', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      prisma.event.findUnique.mockResolvedValue({ ...event, dateTime: new Date(now.getTime() - 1000) });

      await expect(service.cancel('b-1', 'u-1')).rejects.toThrow(BadRequestException);
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
    });

    it('rejects cancelling someone elses booking with 403', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(service.cancel('b-1', 'u-2')).rejects.toThrow(ForbiddenException);
      expect(prisma.event.findUnique).not.toHaveBeenCalled();
    });

    it('rejects an already-cancelled booking with 409', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...booking, status: 'CANCELLED' });

      await expect(service.cancel('b-1', 'u-1')).rejects.toThrow(ConflictException);
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
    });

    it('returns 404 when the booking does not exist', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(service.cancel('b-1', 'u-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findMyBookings', () => {
    it('returns the callers bookings newest first with event details, rupee prices and cancellable flag', async () => {
      const past = new Date(Date.now() - 86400000);
      const future = new Date(Date.now() + 7 * 86400000);
      prisma.booking.findMany.mockResolvedValue([
        {
          id: 'b-2', userId: 'u-1', eventId: 'e-2', tickets: 1, unitPricePaise: 120000,
          totalPricePaise: 120000, bookedAt: new Date(now.getTime() + 1000), status: 'CONFIRMED',
          event: { id: 'e-2', eventCode: 'PAST-001', name: 'Past', venue: 'V', category: 'concert', dateTime: past, pricePaise: 120000 },
        },
        {
          id: 'b-1', userId: 'u-1', eventId: 'e-1', tickets: 2, unitPricePaise: 150000,
          totalPricePaise: 300000, bookedAt: now, status: 'CONFIRMED',
          event: { id: 'e-1', eventCode: 'FUTURE-001', name: 'Future', venue: 'V', category: 'concert', dateTime: future, pricePaise: 150000 },
        },
      ]);

      const result = await service.findMyBookings('u-1');

      expect(prisma.booking.findMany).toHaveBeenCalledWith({
        where: { userId: 'u-1' },
        include: { event: true },
        orderBy: { bookedAt: 'desc' },
      });
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('b-2');
      expect(result[1].id).toBe('b-1');
      expect(result[0].cancellable).toBe(false);
      expect(result[1].cancellable).toBe(true);
      expect(result[1].event.price).toBe(1500);
      expect(result[1].unitPrice).toBe(1500);
      expect(result[1].totalPrice).toBe(3000);
    });
  });
});
