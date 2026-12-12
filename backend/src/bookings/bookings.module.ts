import { Module } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { BookingsController } from './bookings.controller';

/**
 * Bookings feature module. BookingsService is exported so the events
 * controller can delegate /api/events/:id/book and add-seats to it.
 */
@Module({
  providers: [BookingsService],
  controllers: [BookingsController],
  exports: [BookingsService],
})
export class BookingsModule {}