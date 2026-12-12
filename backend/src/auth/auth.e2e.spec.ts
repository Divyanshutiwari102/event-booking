import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../common/prisma/prisma.service';
import { HttpExceptionFilter } from '../common/exception/http-exception.filter';
import { AppModule } from '../app.module';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';

// E2E tests run against the separate test database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public';

/**
 * Builds an in-process Nest app wired the same way main.ts does (global /api
 * prefix, whitelisting ValidationPipe, consistent error filter) so e2e tests
 * exercise the real request handling without binding a TCP port.
 */
async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  return { app, moduleRef };
}

async function truncateTables(prisma: PrismaService) {
  // Order matters: Booking references User and Event.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Booking", "Event", "User" RESTART IDENTITY CASCADE;',
  );
}

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const { app: testApp, moduleRef } = await createTestApp();
    app = testApp;
    prisma = moduleRef.get(PrismaService);
    await app.init();
  });

  afterEach(async () => {
    await truncateTables(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  const baseUser = {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password123',
  };

  async function register(body: any) {
    return request(app.getHttpServer()).post('/api/auth/register').send(body);
  }

  describe('POST /api/auth/register', () => {
    it('rejects a "role" field with 400 (role is never accepted)', async () => {
      const res = await register({ ...baseUser, role: 'ADMIN' });
      expect(res.status).toBe(400);
    });

    it('registers a new user as USER, returns profile without the hash', async () => {
      const res = await register(baseUser);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        email: baseUser.email,
        name: baseUser.name,
        role: 'USER',
      });
      expect(res.body.id).toBeDefined();
      expect(res.body.password).toBeUndefined();
      expect(res.body.hash).toBeUndefined();
    });

    it('rejects a duplicate email with 409', async () => {
      await register(baseUser);
      const res = await register(baseUser);
      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();
    });

    it('normalises the email: "Alice@X.com" then "alice@x.com" -> 409', async () => {
      const first = await register({ ...baseUser, email: 'Alice@X.com' });
      expect(first.status).toBe(201);
      expect(first.body.email).toBe('alice@x.com');

      const second = await register({ ...baseUser, email: 'alice@x.com' });
      expect(second.status).toBe(409);
      expect(second.body.message).toBeDefined();
    });
  });

  describe('POST /api/auth/login', () => {
    const email = 'alice@example.com';
    const password = 'password123';

    beforeEach(async () => {
      const passwordHash = await bcrypt.hash(password, 10);
      await prisma.user.create({
        data: { email, name: 'Alice', password: passwordHash },
        select: { id: true },
      });
    });

    it('returns an access token and the user profile', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password });
      expect(res.status).toBe(200);
      expect(res.body.access_token).toBeDefined();
      expect(typeof res.body.access_token).toBe('string');
      expect(res.body.user).toMatchObject({
        email,
        name: 'Alice',
        role: 'USER',
      });
      expect(res.body.user.id).toBeDefined();
      expect(res.body.user.password).toBeUndefined();
    });

    it('rejects a wrong password with a generic 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'wrongpassword' });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid credentials');
      expect(res.body.error).toBe('Unauthorized');
    });

    it('rejects an unknown email with the same generic 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nope@example.com', password });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid credentials');
      expect(res.body.error).toBe('Unauthorized');
    });

    it('logs in with a differently-cased email', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ALICE@EXAMPLE.COM', password });
      expect(res.status).toBe(200);
      expect(res.body.access_token).toBeDefined();
      expect(res.body.user.email).toBe('alice@example.com');
    });
  });
});