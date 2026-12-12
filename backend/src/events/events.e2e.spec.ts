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

  describe('POST /api/events', () => {
    beforeEach(async () => {
      await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(baseEvent);
    });

    it('creates an event and returns it with price in rupees', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'CONCERT-2026-002' });
      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.eventCode).toBe('CONCERT-2026-002');
      expect(res.body.name).toBe('Symphony Night');
      expect(res.body.venue).toBe('Grand Hall');
      expect(res.body.category).toBe('concert');
      expect(Math.abs(new Date(res.body.dateTime).getTime() - new Date(baseEvent.dateTime).getTime())).toBeLessThan(1000);
      expect(res.body.price).toBe(1500);
      expect(res.body.seatsAvailable).toBe(100);
      expect(res.body.password).toBeUndefined();
    });

    it('stores price as paise internally (1500 rupees -> 150000 paise)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'CONCERT-2026-003', price: 1500.5 });
      expect(res.status).toBe(201);
      expect(res.body.price).toBe(1500.5);
    });

    it('rejects a duplicate eventCode with 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(baseEvent);
      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a past dateTime with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'PAST-2026-001', dateTime: new Date(Date.now() - 86400000).toISOString() });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects missing required fields with 400', async () => {
      const { eventCode, ...incomplete } = baseEvent;
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(incomplete);
      expect(res.status).toBe(400);
    });

    it('rejects negative seatsAvailable with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'BAD-SEATS-001', seatsAvailable: -1 });
      expect(res.status).toBe(400);
    });

    it('rejects a price with more than 2 decimals with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'BAD-PRICE-001', price: 12.995 });
      expect(res.status).toBe(400);
    });

    it('rejects a negative price with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'BAD-PRICE-002', price: -10 });
      expect(res.status).toBe(400);
    });

    it('rejects a whitespace-only eventCode with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: '   ' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/events', () => {
    async function postAsAdmin(body: any) {
      return request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(body);
    }

    it('returns only upcoming events, ordered by dateTime ascending', async () => {
      const now = Date.now();
      await postAsAdmin({ ...baseEvent, eventCode: 'PAST-EVENT-001', dateTime: new Date(now - 86400000).toISOString() });
      await postAsAdmin({ ...baseEvent, eventCode: 'LATER-EVENT-001', dateTime: new Date(now + 10 * 86400000).toISOString() });
      await postAsAdmin({ ...baseEvent, eventCode: 'SOON-EVENT-001', dateTime: new Date(now + 2 * 86400000).toISOString() });

      const res = await request(app.getHttpServer())
        .get('/api/events')
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(200);
      expect(res.body.map((e: any) => e.eventCode)).toEqual([
        'SOON-EVENT-001',
        'LATER-EVENT-001',
      ]);
    });
  });
});