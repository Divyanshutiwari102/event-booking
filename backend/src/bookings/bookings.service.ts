import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ClockService } from '../common/clock/clock.service';
import { BookEventDto } from './dto/book-event.dto';

/**
 * Bookings business logic. Seat changes are atomic: a single conditional
 * update decrements seats only when the event exists, has not started
 * (dateTime > now by ClockService) and has enough seats. If 0 rows changed
 * the reason is worked out from a follow-up read (404 / past / not enough
 * seats) — never read-then-write.
 */
@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService, private readonly clock: ClockService) {}

  async addSeats(eventId: string, seats: number) {
    // Atomic increment: a single SQL update, no read-then-write.
    const result = await this.prisma.event.updateMany({
      where: { id: eventId },
      data: { seatsAvailable: { increment: seats } },
    });

    if (result.count === 0) {
      throw new NotFoundException('Event not found');
    }

    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return this.presentEvent(event);
  }

  async book(dto: BookEventDto, eventId: string, userId: string) {
    const now = this.clock.now();
    const tickets = dto.tickets;

    return this.prisma.$transaction(async (tx) => {
      // Single conditional decrement: seats are reserved atomically.
      const result = await tx.event.updateMany({
        where: {
          id: eventId,
          seatsAvailable: { gte: tickets },
          dateTime: { gt: now },
        },
        data: { seatsAvailable: { decrement: tickets } },
      });

      if (result.count === 0) {
        // No seat was decremented: work out why without any read-then-write
        // on the seating decision itself.
        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) {
          throw new NotFoundException('Event not found');
        }
        if (event.dateTime.getTime() <= now.getTime()) {
          throw new BadRequestException('Bookings are closed: this event has already started.');
        }
        throw new ConflictException(`Not enough seats available: only ${event.seatsAvailable} seat(s) left.`);
      }

      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new NotFoundException('Event not found');
      }

      const booking = await tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          unitPricePaise: event.pricePaise,
          totalPricePaise: event.pricePaise * tickets,
          status: 'CONFIRMED',
        },
      });

      return this.present(booking, event);
    });
  }

  async findMyBookings(userId: string) {
    const now = this.clock.now();
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
    return bookings.map((b) => this.presentBookingWithEvent(b, b.event, now));
  }

  async cancel(bookingId: string, userId: string) {
    const now = this.clock.now();
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) {
        throw new NotFoundException('Booking not found');
      }
      if (booking.userId !== userId) {
        throw new ForbiddenException('You can only cancel your own bookings.');
      }
      if (booking.status === 'CANCELLED') {
        throw new ConflictException('This booking has already been cancelled.');
      }
      const event = await tx.event.findUnique({ where: { id: booking.eventId } });
      if (!event) {
        throw new NotFoundException('Event not found');
      }
      if (event.dateTime.getTime() <= now.getTime()) {
        throw new BadRequestException('Cancellations are closed: this event has already started.');
      }
      // Atomic flip: only succeeds when the booking is still CONFIRMED, so
      // concurrent cancels can't both restore the seats (no read-then-write).
      const flipped = await tx.booking.updateMany({
        where: { id: bookingId, status: 'CONFIRMED' },
        data: { status: 'CANCELLED' },
      });
      if (flipped.count === 0) {
        throw new ConflictException('This booking has already been cancelled.');
      }
      await tx.event.updateMany({
        where: { id: booking.eventId },
        data: { seatsAvailable: { increment: booking.tickets } },
      });
      return this.presentBooking({ ...booking, status: 'CANCELLED' }, event);
    });
  }

  private presentBooking(booking: { id: string; eventId: string; tickets: number; unitPricePaise: number; totalPricePaise: number; bookedAt: Date; status: string }, event: { pricePaise: number }) {
    return {
      id: booking.id,
      eventId: booking.eventId,
      tickets: booking.tickets,
      unitPrice: Number((booking.unitPricePaise / 100).toFixed(2)),
      totalPrice: Number((booking.totalPricePaise / 100).toFixed(2)),
      bookedAt: booking.bookedAt,
      status: booking.status,
    };
  }

  private presentBookingWithEvent(booking: { id: string; eventId: string; tickets: number; unitPricePaise: number; totalPricePaise: number; bookedAt: Date; status: string }, event: { id: string; eventCode: string; name: string; venue: string; category: string; dateTime: Date; pricePaise: number; seatsAvailable: number }, now: Date) {
    return {
      ...this.presentBooking(booking, event),
      event: this.presentEvent(event),
      cancellable: booking.status !== 'CANCELLED' && event.dateTime.getTime() > now.getTime(),
    };
  }

  private presentEvent(event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    dateTime: Date;
    pricePaise: number;
    seatsAvailable: number;
  }) {
    return {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
      price: Number((event.pricePaise / 100).toFixed(2)),
      seatsAvailable: event.seatsAvailable,
    };
  }

  private present(booking: { id: string; eventId: string; tickets: number; unitPricePaise: number; totalPricePaise: number; bookedAt: Date; status: string }, event: { pricePaise: number }) {
    return {
      id: booking.id,
      eventId: booking.eventId,
      tickets: booking.tickets,
      unitPrice: Number((booking.unitPricePaise / 100).toFixed(2)),
      totalPrice: Number((booking.totalPricePaise / 100).toFixed(2)),
      bookedAt: booking.bookedAt,
      status: booking.status,
    };
  }
}