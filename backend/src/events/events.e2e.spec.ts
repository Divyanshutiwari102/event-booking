import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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
      transformOptions: { enableImplicitConversion: true },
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

describe('Events (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let adminId: string;
  let userId: string;

  beforeAll(async () => {
    const { app: testApp, moduleRef } = await createTestApp();
    app = testApp;
    prisma = moduleRef.get(PrismaService);
    jwt = moduleRef.get(JwtService);
    await app.init();
  });

  beforeEach(async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: { email: 'admin@events.test', name: 'Admin', password: hash, role: 'ADMIN' },
      select: { id: true },
    });
    const user = await prisma.user.create({
      data: { email: 'user@events.test', name: 'User', password: hash, role: 'USER' },
      select: { id: true },
    });
    adminId = admin.id;
    userId = user.id;
  });

  afterEach(async () => {
    await truncateTables(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  function token(role: 'ADMIN' | 'USER', id: string) {
    return jwt.sign({ sub: id, email: `${role}@events.test`, role });
  }

  const baseEvent = {
    eventCode: 'CONCERT-2026-001',
    name: 'Symphony Night',
    venue: 'Grand Hall',
    category: 'concert',
    dateTime: new Date(Date.now() + 7 * 86400000).toISOString(),
    price: 1500,
    seatsAvailable: 100,
  };

  describe('authentication', () => {
    it('requires a bearer token on POST /api/events -> 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .send(baseEvent);
      expect(res.status).toBe(401);
    });

    it('requires a bearer token on GET /api/events -> 401', async () => {
      const res = await request(app.getHttpServer()).get('/api/events');
      expect(res.status).toBe(401);
    });

    it('rejects a USER on POST /api/events -> 403', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send(baseEvent);
      expect(res.status).toBe(403);
    });

    it('rejects a USER on PUT /api/events/:id -> 403', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/events/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send(baseEvent);
      expect(res.status).toBe(403);
    });

    it('rejects a USER on DELETE /api/events/:id -> 403', async () => {
      const res = await request(app.getHttpServer())
        .delete('/api/events/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(403);
    });

    it('allows any authenticated user on GET /api/events', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events')
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('allows ADMIN on POST /api/events', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(baseEvent);
      expect(res.status).toBe(201);
    });
  });
});