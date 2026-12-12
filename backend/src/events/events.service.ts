import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { ClockService } from '../common/clock/clock.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { SearchEventsDto } from './dto/search-event.dto';

/**
 * Events business logic. Events are read through the ClockService so tests
 * can control "now" (upcoming window, future dateTime, etc.). Price is
 * converted rupees <-> integer paise at the API boundary. Duplicate eventCode
 * enforcement relies on the DB unique constraint (P2002 is detected by
 * error.code, not instanceof).
 */
@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  async create(dto: CreateEventDto, userId: string) {
    const now = this.clock.now();
    if (new Date(dto.dateTime).getTime() <= now.getTime()) {
      throw new BadRequestException('Event dateTime must be in the future.');
    }

    const pricePaise = Math.round(dto.price * 100);

    try {
      const event = await this.prisma.event.create({
        data: {
          eventCode: dto.eventCode,
          name: dto.name,
          venue: dto.venue,
          category: dto.category,
          dateTime: dto.dateTime,
          pricePaise,
          seatsAvailable: dto.seatsAvailable,
          createdById: userId,
        },
      });
      return event;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('An event with this eventCode already exists.');
      }
      throw error;
    }
  }

  async findAll() {
    const now = this.clock.now();
    return this.prisma.event.findMany({
      where: { dateTime: { gte: now } },
      orderBy: { dateTime: 'asc' },
    });
  }

  async search(dto: SearchEventsDto) {
    const now = this.clock.now();
    const from = dto.from ? new Date(dto.from) : null;
    const to = dto.to ? new Date(dto.to) : null;

    if (from && Number.isNaN(from.getTime())) {
      throw new BadRequestException('"from" is not a valid ISO date/time.');
    }
    if (to && Number.isNaN(to.getTime())) {
      throw new BadRequestException('"to" is not a valid ISO date/time.');
    }
    if (from && to && from.getTime() > to.getTime()) {
      throw new BadRequestException('"from" must be on or before "to".');
    }
    if (dto.minPrice != null && dto.maxPrice != null && dto.minPrice > dto.maxPrice) {
      throw new BadRequestException('"minPrice" must be less than or equal to "maxPrice".');
    }

    // Inclusive bounds: a date-only ISO string ('2026-12-20') means the whole
    // day (start of day / end of day in UTC); a full ISO date-time is used as
    // an instant. UTC constructors keep results time-zone independent.
    const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
    const fromInclusive =
      from && DATE_ONLY.test(dto.from!)
        ? new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()))
        : from;
    const toInclusive =
      to && DATE_ONLY.test(dto.to!)
        ? new Date(
            Date.UTC(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
          )
        : to;

    const filters: Record<string, unknown>[] = [];
    if (dto.name) filters.push({ name: { contains: dto.name, mode: 'insensitive' } });
    if (dto.venue) filters.push({ venue: { contains: dto.venue, mode: 'insensitive' } });
    if (dto.category) filters.push({ category: { equals: dto.category, mode: 'insensitive' } });
    if (fromInclusive) filters.push({ dateTime: { gte: fromInclusive } });
    if (toInclusive) filters.push({ dateTime: { lte: toInclusive } });
    if (dto.minPrice != null) filters.push({ pricePaise: { gte: Math.round(dto.minPrice * 100) } });
    if (dto.maxPrice != null) filters.push({ pricePaise: { lte: Math.round(dto.maxPrice * 100) } });

    return this.prisma.event.findMany({
      where: {
        AND: [{ dateTime: { gte: now } }, ...filters],
      },
      orderBy: { dateTime: 'asc' },
    });
  }

  async update(id: string, dto: UpdateEventDto) {
    const now = this.clock.now();
    if (dto.dateTime && new Date(dto.dateTime).getTime() <= now.getTime()) {
      throw new BadRequestException('Event dateTime must be in the future.');
    }

    const data: Record<string, unknown> = {};
    if (dto.eventCode != null) data.eventCode = dto.eventCode;
    if (dto.name != null) data.name = dto.name;
    if (dto.venue != null) data.venue = dto.venue;
    if (dto.category != null) data.category = dto.category;
    if (dto.dateTime != null) data.dateTime = dto.dateTime;
    if (dto.price != null) data.pricePaise = Math.round(dto.price * 100);

    try {
      const event = await this.prisma.event.update({ where: { id }, data });
      return event;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2025') {
        throw new NotFoundException('Event not found');
      }
      if (code === 'P2002') {
        throw new ConflictException('An event with this eventCode already exists.');
      }
      throw error;
    }
  }

  async remove(id: string) {
    const bookingCount = await this.prisma.booking.count({ where: { eventId: id } });
    if (bookingCount > 0) {
      throw new ConflictException('Cannot delete an event that has existing bookings.');
    }

    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2025') {
        throw new NotFoundException('Event not found');
      }
      throw error;
    }
  }
}