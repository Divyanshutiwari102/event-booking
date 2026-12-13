import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CommonModule } from '../../src/common/common.module';
import { GuardController } from './guard.controller';

@Module({
  imports: [
    // CommonModule is global so PrismaService is injectable everywhere,
    // including guards that must check the user still exists in the DB.
    CommonModule,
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