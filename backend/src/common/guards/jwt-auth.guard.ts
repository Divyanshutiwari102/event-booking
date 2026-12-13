import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

type TokenPayload = { sub: string; email: string; role: string };

/**
 * Extracts and verifies the Bearer JWT from the Authorization header.
 * No token / invalid token -> 401. On success attaches the token payload
 * ({ sub: user id, email, role }) to req.user so @CurrentUser() and
 * RolesGuard can read it. The user id always comes from the token, never
 * from the request body. A valid signature is not enough: the user must
 * still exist in the database, otherwise a token for a deleted user would
 * surface downstream as a foreign-key violation (P2003) / 500 instead of
 * a clean 401.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const auth = request.headers.authorization ?? '';
    const match = auth.match(/^Bearer\s+(\S+)$/);
    if (!match) {
      throw new UnauthorizedException('Missing token');
    }

    let payload: TokenPayload;
    try {
      payload = this.jwt.verify<TokenPayload>(match[1]);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (!payload.sub) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    // Reject tokens whose user no longer exists before any controller
    // runs, so a deleted user can never book seats or hit a 500.
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    request.user = { sub: payload.sub, email: payload.email, role: payload.role };
    return true;
  }
}