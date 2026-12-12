import { Module, Global } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { ClockService } from './clock/clock.service';

// Global so every feature module (auth, events, bookings) can inject
// PrismaService and ClockService without re-importing CommonModule.
@Global()
@Module({
  providers: [PrismaService, ClockService],
  exports: [PrismaService, ClockService],
})
export class CommonModule {}