import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EventsService } from './events.service';
import { BookingsService } from '../bookings/bookings.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { SearchEventsDto } from './dto/search-event.dto';
import { BookEventDto } from '../bookings/dto/book-event.dto';
import { AddSeatsDto } from '../bookings/dto/add-seats.dto';

/**
 * Events routes. All routes require a JWT; mutations are ADMIN only
 * (USER -> 403, no token -> 401). `GET /api/events/search` is declared
 * before the parameterised `/:id` routes.
 */
@Controller('events')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly bookingsService: BookingsService,
  ) {}

  @Post()
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateEventDto, @CurrentUser() userId: string) {
    return this.eventsService.create(dto, userId).then((event) =>
      this.present(event),
    );
  }

  @Post(':id/book')
  @HttpCode(HttpStatus.CREATED)
  book(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BookEventDto, @CurrentUser() userId: string) {
    return this.bookingsService.book(dto, id, userId);
  }

  @Post(':id/add-seats')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  addSeats(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddSeatsDto) {
    return this.bookingsService.addSeats(id, dto.seats);
  }

  @Get()
  async findAll() {
    return (await this.eventsService.findAll()).map((event) => this.present(event));
  }

  @Get('search')
  async search(@Query() dto: SearchEventsDto) {
    return (await this.eventsService.search(dto)).map((event) =>
      this.present(event),
    );
  }

  @Put(':id')
  @Roles('ADMIN')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.update(id, dto).then((event) =>
      this.present(event),
    );
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.eventsService.remove(id);
  }

  private present(event: {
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
}