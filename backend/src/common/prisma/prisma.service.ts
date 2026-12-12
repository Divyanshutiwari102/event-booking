import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * PrismaService wraps PrismaClient as a NestJS provider so it can be injected
 * everywhere. It connects on module init. The database URL comes from the
 * DATABASE_URL environment variable (tests point it at event_booking_test).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
  }
}
