import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

/**
 * Extracts and verifies the Bearer JWT from the Authorization header.
 * No token / invalid token -> 401. On success attaches the token payload
 * ({ sub: user id, email, role }) to req.user so @CurrentUser() and
 * RolesGuard can read it. The user id always comes from the token, never
 * from the request body.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const auth = request.headers.authorization ?? '';
    const match = auth.match(/^Bearer\s+(\S+)$/);
    if (!match) {
      throw new UnauthorizedException('Missing token');
    }

    try {
      request.user = this.jwt.verify(match[1]);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return true;
  }
}