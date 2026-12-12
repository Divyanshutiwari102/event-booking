import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { GuardController } from './guard.controller';

@Module({
  imports: [
    // Test-only JWT registration (no process.env in module decorators).
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: 'test-secret',
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [GuardController],
})
export class GuardModule {}