import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { Roles } from '../../src/common/decorators/roles.decorator';
import { CurrentUser } from '../../src/common/decorators/current-user.decorator';

/**
 * Test-only controller used to prove the auth guards. Not mounted in
 * AppModule (kept out of production routes).
 */
@Controller('guard')
export class GuardController {
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() userId: string) {
    return { userId };
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  admin() {
    return { ok: true };
  }
}