import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BookingsService } from './bookings.service';

/**
 * Booking routes owned by the authenticated user: list my bookings and
 * cancel one. Mutations need no role — any logged-in user can touch their
 * own bookings (ownership is enforced in the service).
 */
@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get('me')
  me(@CurrentUser() userId: string) {
    return this.bookingsService.findMyBookings(userId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() userId: string) {
    return this.bookingsService.cancel(id, userId);
  }
}