import { Injectable } from '@nestjs/common';
import { RegisterDto } from './dto/register.dto';

/**
 * Auth business logic. Stubbed in this cycle; register() is implemented for
 * real (bcrypt hash, Prisma insert, unique-email check) in the next cycle.
 */
@Injectable()
export class AuthService {
  register(dto: RegisterDto) {
    // Placeholder: cycle 2 performs the actual insert.
    return { email: dto.email, name: dto.name };
  }
}