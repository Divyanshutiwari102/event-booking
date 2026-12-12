import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type ms from 'ms';
import { PrismaService } from '../common/prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

/**
 * Auth business logic: hashing passwords, persisting users, enforcing unique
 * email, issuing JWTs, and verifying credentials. Passwords never leak out of
 * this service.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    // Emails are normalised (trim + lowercase) before any lookup or write so
    // 'Alice@X.com' and 'alice@x.com' are the same user.
    const email = dto.email.trim().toLowerCase();

    const passwordHash = await bcrypt.hash(
      dto.password,
      Number(process.env.BCRYPT_SALT_ROUNDS ?? 10),
    );

    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          name: dto.name,
          password: passwordHash,
          // role defaults to USER in the schema; register never accepts a role.
        },
        select: { id: true, email: true, name: true, role: true },
      });
      return user;
    } catch (error) {
      // Prisma unique-constraint violation on email (P2002).
      if (error && typeof error === 'object' && (error as { code?: string }).code === 'P2002') {
        throw new ConflictException('A user with this email already exists.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    // Emails are normalised (trim + lowercase) so login is case-insensitive.
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Generic failure message: do not reveal whether the email exists.
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // JWT_EXPIRES_IN is an ms-style string; see comment in auth.module.ts.
    const access_token = this.jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      { expiresIn: (process.env.JWT_EXPIRES_IN ?? '7d') as ms.StringValue },
    );

    return {
      access_token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }
}