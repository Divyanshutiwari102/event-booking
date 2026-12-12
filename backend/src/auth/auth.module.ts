import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type ms from 'ms';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [
    ConfigModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      // JWT_EXPIRES_IN is an ms-style string ("7d", "3600"); cast to the
      // template-literal StringValue type NestJS JWT v11 expects.
      signOptions: {
        expiresIn: (process.env.JWT_EXPIRES_IN ?? '7d') as ms.StringValue,
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}