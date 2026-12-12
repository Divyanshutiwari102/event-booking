import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../common/prisma/prisma.service';
import { AppModule } from '../app.module';
import { configureApp } from '../app-config';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';

// E2E tests run against the separate test database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public';

/**
 * Builds an in-process Nest app wired with the real application configuration
 * (configureApp, the same one main.ts uses).
 */
async function createTestApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  return { app, moduleRef };
}

async function truncateTables(prisma: PrismaService) {
  // Order matters: Booking references User and Event.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Booking", "Event", "User" RESTART IDENTITY CASCADE;',
  );
}

describe('Bookings (e2e)', () => {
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
      data: { email: 'admin@bookings.test', name: 'Admin', password: hash, role: 'ADMIN' },
      select: { id: true },
    });
    const user = await prisma.user.create({
      data: { email: 'user@bookings.test', name: 'User', password: hash, role: 'USER' },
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
    return jwt.sign({ sub: id, email: `${role}@bookings.test`, role });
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

  async function postAsAdmin(body: any) {
    return request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
      .send(body);
  }

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats and returns the updated event -> 200', async () => {
      const created = await postAsAdmin(baseEvent);
      const eventId = created.body.id;

      const res = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ seats: 10 });
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(eventId);
      expect(res.body.seatsAvailable).toBe(baseEvent.seatsAvailable + 10);
      expect(res.body.price).toBe(1500);

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(baseEvent.seatsAvailable + 10);
    });

    it('rejects a non-admin user with 403 and a missing token with 401', async () => {
      const created = await postAsAdmin(baseEvent);
      const asUser = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/add-seats`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ seats: 10 });
      expect(asUser.status).toBe(403);
      const asNobody = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/add-seats`)
        .send({ seats: 10 });
      expect(asNobody.status).toBe(401);
    });

    it('rejects an unknown event with 404', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events/00000000-0000-0000-0000-000000000000/add-seats')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ seats: 10 });
      expect(res.status).toBe(404);
      expect(res.body.message).toBeDefined();
    });

    it.each([0, -1, 1.5, '2', null, 100001])('rejects seats %p with 400', async (seats) => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/add-seats`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ seats });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects missing seats with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/add-seats`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({});
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/events/:id/book', () => {
    it('requires a bearer token -> 401', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer()).post(`/api/events/${created.body.id}/book`).send({ tickets: 1 });
      expect(res.status).toBe(401);
    });

    it.each([0, -1, 1.5, '2'])('rejects tickets %p with 400', async (tickets) => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects missing tickets with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({});
      expect(res.status).toBe(400);
    });

    it('rejects extra fields with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1, extra: 'nope' });
      expect(res.status).toBe(400);
    });

    it('rejects null tickets with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: null });
      expect(res.status).toBe(400);
    });

    it('rejects a past event with 400', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'PAST-BOOK-001',
          name: 'Past Night',
          venue: 'Grand Hall',
          category: 'concert',
          dateTime: new Date(Date.now() - 86400000),
          pricePaise: 10000,
          seatsAvailable: 5,
          createdById: adminId,
        },
      });
      const res = await request(app.getHttpServer())
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects more tickets than seats available with 409 and leaves seats unchanged', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'FEW-SEATS-001', seatsAvailable: 1 });
      const eventId = created.body.id;

      // Take the last seat.
      const first = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(first.status).toBe(201);

      const res = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();

      // Seats still at zero and only one booking row exists.
      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(0);
      const count = await prisma.booking.count({ where: { eventId } });
      expect(count).toBe(1);
    });

    it('rejects a non-uuid event id with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events/not-a-uuid/book')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(res.status).toBe(400);
    });

    it('rejects an unknown event with 404', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events/00000000-0000-0000-0000-000000000000/book')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(res.status).toBe(404);
      expect(res.body.message).toBeDefined();
    });

    it('books tickets and decrements seats -> 201', async () => {
      const created = await postAsAdmin(baseEvent);
      const eventId = created.body.id;

      const res = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.eventId).toBe(eventId);
      expect(res.body.tickets).toBe(1);
      expect(res.body.unitPrice).toBe(1500);
      expect(res.body.totalPrice).toBe(1500);
      expect(res.body.status).toBe('CONFIRMED');
      expect(res.body.bookedAt).toBeDefined();

      // Seats decremented and the price at booking time persisted.
      const booking = await prisma.booking.findUnique({ where: { id: res.body.id } });
      expect(booking).not.toBeNull();
      expect(booking!.userId).toBe(userId);
      expect(booking!.unitPricePaise).toBe(150000);
      expect(booking!.totalPricePaise).toBe(150000);

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(99);
    });
  });
});
