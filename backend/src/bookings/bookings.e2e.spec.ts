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

  describe('GET /api/bookings/me', () => {
    it('requires a bearer token -> 401', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer()).get('/api/bookings/me');
      expect(res.status).toBe(401);
    });

    it('returns the callers bookings newest first with event details, rupee prices and a cancellable flag -> 200', async () => {
      const future = await postAsAdmin({ ...baseEvent, eventCode: 'ME-FUTURE-001' });
      const { price: _price, ...pastEventData } = baseEvent;
      const past = await prisma.event.create({
        data: { ...pastEventData, eventCode: 'ME-PAST-001', dateTime: new Date(Date.now() - 86400000), pricePaise: 12000 },
      });

      const older = await prisma.booking.create({
        data: { userId, eventId: future.body.id, tickets: 2, unitPricePaise: 150000, totalPricePaise: 300000, status: 'CONFIRMED' },
        select: { id: true },
      });
      await new Promise((r) => setTimeout(r, 30));
      const newer = await prisma.booking.create({
        data: { userId, eventId: past.id, tickets: 1, unitPricePaise: 120000, totalPricePaise: 120000, status: 'CONFIRMED' },
        select: { id: true },
      });

      // Another users booking must not leak into the callers list.
      await prisma.booking.create({
        data: { userId: adminId, eventId: future.body.id, tickets: 1, unitPricePaise: 150000, totalPricePaise: 150000, status: 'CONFIRMED' },
      });

      const res = await request(app.getHttpServer())
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].id).toBe(newer.id);
      expect(res.body[1].id).toBe(older.id);

      // Newest first: bookedAt descending.
      const bookedAt = res.body.map((b: any) => new Date(b.bookedAt).getTime());
      for (let i = 1; i < bookedAt.length; i++) {
        expect(bookedAt[i]).toBeLessThanOrEqual(bookedAt[i - 1]);
      }

      for (const b of res.body) {
        expect(b.userId).toBeUndefined();
        expect(b.event).toMatchObject({
          id: expect.any(String),
          eventCode: expect.any(String),
          name: expect.any(String),
          venue: expect.any(String),
          category: expect.any(String),
          dateTime: expect.any(String),
          price: expect.any(Number),
        });
        expect(typeof b.cancellable).toBe('boolean');
      }

      // Past-event booking is not cancellable; future-event one is.
      expect(res.body[0].cancellable).toBe(false);
      expect(res.body[1].cancellable).toBe(true);

      // Prices converted from paise to rupees.
      expect(res.body[0].unitPrice).toBe(1200);
      expect(res.body[0].totalPrice).toBe(1200);
      expect(res.body[1].unitPrice).toBe(1500);
      expect(res.body[1].totalPrice).toBe(3000);
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('requires a bearer token -> 401', async () => {
      const created = await postAsAdmin(baseEvent);
      const booked = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      const res = await request(app.getHttpServer()).post(`/api/bookings/${booked.body.id}/cancel`);
      expect(res.status).toBe(401);
    });

    it('cancels an owned booking and restores the seats atomically -> 200', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'CANCEL-OK-001', seatsAvailable: 3 });
      const eventId = created.body.id;

      const booked = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 2 });
      expect(booked.status).toBe(201);

      const res = await request(app.getHttpServer())
        .post(`/api/bookings/${booked.body.id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(booked.body.id);
      expect(res.body.eventId).toBe(eventId);
      expect(res.body.tickets).toBe(2);
      expect(res.body.status).toBe('CANCELLED');

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(3); // both seats restored
      const booking = await prisma.booking.findUnique({ where: { id: booked.body.id } });
      expect(booking!.status).toBe('CANCELLED');
    });

    it('rejects cancelling someone elses booking with 403', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'CANCEL-403-001' });
      const booked = await prisma.booking.create({
        data: {
          userId: adminId,
          eventId: created.body.id,
          tickets: 1,
          unitPricePaise: 150000,
          totalPricePaise: 150000,
          status: 'CONFIRMED',
        },
        select: { id: true },
      });

      const res = await request(app.getHttpServer())
        .post(`/api/bookings/${booked.id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(403);
      expect(res.body.message).toBeDefined();
    });

    it('cannot cancel twice -> second cancel returns 409', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'CANCEL-409-001', seatsAvailable: 3 });
      const booked = await request(app.getHttpServer())
        .post(`/api/events/${created.body.id}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(booked.status).toBe(201);

      const first = await request(app.getHttpServer())
        .post(`/api/bookings/${booked.body.id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(first.status).toBe(200);

      const second = await request(app.getHttpServer())
        .post(`/api/bookings/${booked.body.id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(second.status).toBe(409);
      expect(second.body.message).toBeDefined();

      // Seats restored exactly once.
      const event = await prisma.event.findUnique({ where: { id: created.body.id } });
      expect(event!.seatsAvailable).toBe(3);
    });

    it('rejects cancelling a past-event booking with 400', async () => {
      const { price: _price, ...eventData } = baseEvent;
      const event = await prisma.event.create({
        data: { ...eventData, eventCode: 'CANCEL-400-001', dateTime: new Date(Date.now() - 86400000), pricePaise: 10000 },
      });
      const booked = await prisma.booking.create({
        data: { userId, eventId: event.id, tickets: 1, unitPricePaise: 100000, totalPricePaise: 100000, status: 'CONFIRMED' },
        select: { id: true },
      });

      const res = await request(app.getHttpServer())
        .post(`/api/bookings/${booked.id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it.each([
      { id: 'not-a-uuid', status: 400 },
      { id: '00000000-0000-0000-0000-000000000000', status: 404 },
    ])('rejects $id booking id with $status', async ({ id, status }) => {
      const res = await request(app.getHttpServer())
        .post(`/api/bookings/${id}/cancel`)
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(res.status).toBe(status);
    });
  });

  describe('concurrency (book)', () => {
    it('serializes 10 parallel 1-ticket bookings on a 3-seat event -> exactly 3 succeed, 7 x 409, seats reach 0', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'CONC-BOOK-001', seatsAvailable: 3 });
      const eventId = created.body.id;

      const outcomes = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app.getHttpServer())
            .post(`/api/events/${eventId}/book`)
            .set('Authorization', `Bearer ${token('USER', userId)}`)
            .send({ tickets: 1 })
            .then((r) => r.status)
        ),
      );

      expect(outcomes.filter((s) => s === 201)).toHaveLength(3);
      expect(outcomes.filter((s) => s === 409)).toHaveLength(7);

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(0);
      expect(await prisma.booking.count({ where: { eventId } })).toBe(3);
    });
  });

  describe('concurrency (cancel)', () => {
    it('serializes 5 parallel cancels of one booking -> exactly one 200, rest 409, seats restored once', async () => {
      const created = await postAsAdmin({ ...baseEvent, eventCode: 'CONC-CANCEL-001', seatsAvailable: 1 });
      const eventId = created.body.id;

      const booked = await request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .send({ tickets: 1 });
      expect(booked.status).toBe(201);
      expect((await prisma.event.findUnique({ where: { id: eventId } })!)!.seatsAvailable).toBe(0);

      const outcomes = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app.getHttpServer())
            .post(`/api/bookings/${booked.body.id}/cancel`)
            .set('Authorization', `Bearer ${token('USER', userId)}`)
            .then((r) => r.status)
        ),
      );

      expect(outcomes.filter((s) => s === 200)).toHaveLength(1);
      expect(outcomes.filter((s) => s === 409)).toHaveLength(4);

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      expect(event!.seatsAvailable).toBe(1); // restored exactly once
      expect((await prisma.booking.findUnique({ where: { id: booked.body.id } }))!.status).toBe('CANCELLED');
    });
  });
});
