import {
  BadRequestException,
  ConflictException,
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