import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type ms from 'ms';
import { AuthModule } from './auth/auth.module';
import { EventsModule } from './events/events.module';
import { BookingsModule } from './bookings/bookings.module';
import { CommonModule } from './common/common.module';

/**
 * Single, global JWT module registration. Every feature module (auth,
 * events, bookings) can inject JwtService without importing JwtModule
 * itself, and the guards work anywhere. JWT_SECRET still fails fast:
 * main.ts requires it before the application is created.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      global: true,
      useFactory: async (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (config.get<string>('JWT_EXPIRES_IN') ?? '7d') as ms.StringValue,
        },
      }),
      inject: [ConfigService],
    }),
    CommonModule,
    AuthModule,
    EventsModule,
    BookingsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}