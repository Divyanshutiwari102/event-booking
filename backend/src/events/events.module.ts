import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { BookingsModule } from '../bookings/bookings.module';

@Module({
  controllers: [EventsController],
  providers: [EventsService],
  imports: [BookingsModule],
  exports: [EventsService],
})
export class EventsModule {}