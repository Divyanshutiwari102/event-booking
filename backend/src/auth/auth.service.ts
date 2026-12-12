import { Injectable, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { RegisterDto } from './dto/register.dto';

/**
 * Auth business logic: hashing passwords, persisting users, and enforcing
 * unique email. Money/passwords never leak out of this service.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(
      dto.password,
      Number(process.env.BCRYPT_SALT_ROUNDS ?? 10),
    );

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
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
}