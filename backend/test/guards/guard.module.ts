import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { GuardController } from './guard.controller';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'test-secret',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [GuardController],
})
export class GuardModule {}