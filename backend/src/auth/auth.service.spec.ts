import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../common/prisma/prisma.service';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

/**
 Unit tests for AuthService. PrismaService and JwtService are mocked so no
 database or real JWT signing is involved.
 */
describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { create: jest.Mock; findUnique: jest.Mock };
  };
  let jwt: JwtService;

  const baseDto: RegisterDto = {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password123',
  };

  beforeEach(async () => {
    prisma = {
      user: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
    };
    jwt = { sign: jest.fn(() => 'access-token') } as unknown as JwtService;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('register', () => {
    it('hashes the password and never stores it in plain text', async () => {
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'alice@example.com',
        name: 'Alice',
        role: 'USER',
      });

      const user = await service.register(baseDto);

      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      const call = prisma.user.create.mock.calls[0][0];
      expect(call.data.email).toBe('alice@example.com');
      expect(call.data.password).not.toBe('password123');
      expect(call.data.name).toBe('Alice');
      // role defaults to USER; register never accepts a role.
      expect(call.data.role).toBeUndefined();
      expect(await bcrypt.compare('password123', call.data.password)).toBe(
        true,
      );
      expect(user).toMatchObject({
        id: 'user-1',
        email: 'alice@example.com',
        name: 'Alice',
        role: 'USER',
      });
      expect(Object.keys(user)).not.toContain('password');
      expect(Object.keys(user)).not.toContain('hash');
    });

    it('normalises the email (trim + lowercase)', async () => {
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'alice@x.com',
        name: 'Alice',
        role: 'USER',
      });

      await service.register({ ...baseDto, email: '  ALICE@X.COM  ' });

      const call = prisma.user.create.mock.calls[0][0];
      expect(call.data.email).toBe('alice@x.com');
    });

    it('throws ConflictException on a duplicate email', async () => {
      // Prisma unique-constraint violation on email (P2002).
      prisma.user.create.mockRejectedValue({ code: 'P2002' } as never);

      await expect(service.register(baseDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('re-throws non-unique errors', async () => {
      prisma.user.create.mockRejectedValue(new Error('database is on fire'));

      await expect(service.register(baseDto)).rejects.toThrow(
        'database is on fire',
      );
    });
  });

  describe('login', () => {
    const passwordHash = bcrypt.hashSync(baseDto.password, 10);

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: baseDto.email,
        name: 'Alice',
        password: passwordHash,
        role: 'USER',
      });
    });

    it('throws the same UnauthorizedException for an unknown email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nope@example.com', password: baseDto.password }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws the same UnauthorizedException for a wrong password', async () => {
      await expect(
        service.login({ email: baseDto.email, password: 'wrongpassword' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('is case-insensitive on the email', async () => {
      await service.login({
        email: 'ALICE@EXAMPLE.COM',
        password: baseDto.password,
      });
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'alice@example.com' },
      });
    });

    it('issues a token whose payload contains sub and role', async () => {
      const tokens = await service.login(baseDto);

      expect(jwt.sign).toHaveBeenCalledTimes(1);
      expect(jwt.sign).toHaveBeenCalledWith(
        { sub: 'user-1', email: baseDto.email, role: 'USER' },
        expect.any(Object),
      );
      expect(tokens.access_token).toBe('access-token');
      expect(tokens.user).toMatchObject({
        id: 'user-1',
        email: baseDto.email,
        name: 'Alice',
        role: 'USER',
      });
      expect(Object.keys(tokens.user)).not.toContain('password');
    });
  });
});