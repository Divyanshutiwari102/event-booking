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
 * (configureApp, the same one main.ts uses) so e2e tests exercise the actual
 * API surface without binding a TCP port.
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

    it('stores price as paise internally (1500.5 rupees -> 150050 paise)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: 'CONCERT-2026-003', price: 1500.5 });
      expect(res.status).toBe(201);
      expect(res.body.price).toBe(1500.5);

      // Read back from the database: price is stored as integer paise.
      const stored = await prisma.event.findUnique({ where: { eventCode: 'CONCERT-2026-003' } });
      expect(stored).not.toBeNull();
      expect(stored!.pricePaise).toBe(150050);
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

    it.each([null, '', 'abc'])('rejects seatsAvailable %p with 400', async (seats) => {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: `BAD-SEATS-${String(seats)}`, seatsAvailable: seats });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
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

    it.each([null, '', 'abc'])('rejects price %p with 400', async (price) => {
      // null, "" and "abc" are not valid prices: they must be rejected with
      // 400, not silently stored as 0.
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ ...baseEvent, eventCode: `BAD-PRICE-${String(price)}`, price });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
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

  describe('GET /api/events/search', () => {
    function eventCodes(body: any) {
      return body.map((e: any) => e.eventCode);
    }

    async function postAsAdmin(body: any) {
      return request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(body);
    }

    const now = Date.now();
    const day = 86400000;

    beforeEach(async () => {
      await postAsAdmin({ ...baseEvent, eventCode: 'EVENT-CONCERT', name: 'Rock Night', venue: 'Arena Hall', category: 'concert', dateTime: new Date(now + 2 * day).toISOString(), price: 1200, seatsAvailable: 50 });
      await postAsAdmin({ ...baseEvent, eventCode: 'EVENT-CONF', name: 'Tech Summit', venue: 'Convention Center', category: 'conference', dateTime: new Date(now + 5 * day).toISOString(), price: 2500, seatsAvailable: 30 });
      await postAsAdmin({ ...baseEvent, eventCode: 'EVENT-SPORT', name: 'City Marathon', venue: 'Central Park', category: 'sports', dateTime: new Date(now + 30 * day).toISOString(), price: 800, seatsAvailable: 100 });
    });

    it('filters by name contains, case-insensitive', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ name: 'NIGHT' });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual(['EVENT-CONCERT']);
    });

    it('filters by venue contains, case-insensitive', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ venue: 'park' });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual(['EVENT-SPORT']);
    });

    it('filters by category exact match, case-insensitive', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ category: 'Conference' });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual(['EVENT-CONF']);
    });

    it('filters by from and to inclusive dates', async () => {
      const from = new Date(now + 3 * day).toISOString().slice(0, 10); // excludes the +2-day concert
      const to = new Date(now + 31 * day).toISOString().slice(0, 10); // includes the +30-day sports event
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ from, to });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual(['EVENT-CONF', 'EVENT-SPORT']);
    });

    it('filters by minPrice and maxPrice in rupees', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ minPrice: 1000, maxPrice: 1500 });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual(['EVENT-CONCERT']);
    });

    it('combines filters with AND', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ name: 'Rock', category: 'sports' });
      expect(res.status).toBe(200);
      expect(eventCodes(res.body)).toEqual([]);
    });

    it('rejects from after to with 400', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ from: new Date(now + 30 * day).toISOString(), to: new Date(now + 2 * day).toISOString() });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects minPrice greater than maxPrice with 400', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ minPrice: 3000, maxPrice: 800 });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects an invalid date with 400', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ from: 'not-a-date' });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });

    it('rejects an unknown query parameter with 400', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/events/search')
        .set('Authorization', `Bearer ${token('USER', userId)}`)
        .query({ foo: 'bar' });
      expect(res.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id', () => {
    async function postAsAdmin(body: any) {
      return request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(body);
    }

    const uuidRegex = /^[0-9a-f-]{36}$/;

    it('updates an event and returns it with price in rupees', async () => {
      const created = await postAsAdmin(baseEvent);
      const eventId = created.body.id;

      const res = await request(app.getHttpServer())
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ name: 'Renamed Night', price: 2250, venue: 'New Hall' });
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(eventId);
      expect(res.body.name).toBe('Renamed Night');
      expect(res.body.price).toBe(2250);
      expect(res.body.venue).toBe('New Hall');
      // seatsAvailable is not touched by PUT.
      expect(res.body.seatsAvailable).toBe(100);
      expect(res.body.eventCode).toBe(baseEvent.eventCode);
      expect(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(res.body.dateTime)).toBe(true);
    });

    it('rejects seatsAvailable in the body with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .put(`/api/events/${created.body.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ seatsAvailable: 999 });
      expect(res.status).toBe(400);
    });

    it('rejects an unknown event id with 404', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/events/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ name: 'Renamed' });
      expect(res.status).toBe(404);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a non-uuid id with 400', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/events/not-a-uuid')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ name: 'Renamed' });
      expect(res.status).toBe(400);
    });

    it('rejects a duplicate eventCode on update with 409', async () => {
      const first = await postAsAdmin(baseEvent);
      const second = await postAsAdmin({ ...baseEvent, eventCode: 'OTHER-EVENT-001' });
      const res = await request(app.getHttpServer())
        .put(`/api/events/${second.body.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ eventCode: baseEvent.eventCode });
      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();
    });

    it('rejects a past dateTime on update with 400', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .put(`/api/events/${created.body.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ dateTime: new Date(Date.now() - 86400000).toISOString() });
      expect(res.status).toBe(400);
    });

    it('returns the updated eventCode in the response', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .put(`/api/events/${created.body.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send({ eventCode: 'UPDATED-CODE-001' });
      expect(res.status).toBe(200);
      expect(res.body.eventCode).toBe('UPDATED-CODE-001');
      expect(uuidRegex.test(res.body.id)).toBe(true);
    });
  });

  describe('DELETE /api/events/:id', () => {
    async function postAsAdmin(body: any) {
      return request(app.getHttpServer())
        .post('/api/events')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`)
        .send(body);
    }

    it('deletes an event with no bookings -> 204', async () => {
      const created = await postAsAdmin(baseEvent);
      const res = await request(app.getHttpServer())
        .delete(`/api/events/${created.body.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`);
      expect(res.status).toBe(204);
    });

    it('returns 409 when the event has any booking', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: baseEvent.eventCode,
          name: baseEvent.name,
          venue: baseEvent.venue,
          category: baseEvent.category,
          dateTime: baseEvent.dateTime,
          pricePaise: Math.round(baseEvent.price * 100),
          seatsAvailable: baseEvent.seatsAvailable,
          createdById: adminId,
        },
      });
      await prisma.booking.create({
        data: {
          id: 'booking-for-delete-test',
          userId,
          eventId: event.id,
          tickets: 2,
          unitPricePaise: Math.round(baseEvent.price * 100),
          totalPricePaise: baseEvent.price * 100 * 2,
        },
      });
      const res = await request(app.getHttpServer())
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`);
      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();
      // the event must still exist
      const check = await request(app.getHttpServer())
        .get('/api/events')
        .set('Authorization', `Bearer ${token('USER', userId)}`);
      expect(check.body.map((e: any) => e.id)).toContain(event.id);
    });

    it('rejects an unknown event id with 404', async () => {
      const res = await request(app.getHttpServer())
        .delete('/api/events/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`);
      expect(res.status).toBe(404);
    });

    it('rejects a non-uuid id with 400', async () => {
      const res = await request(app.getHttpServer())
        .delete('/api/events/not-a-uuid')
        .set('Authorization', `Bearer ${token('ADMIN', adminId)}`);
      expect(res.status).toBe(400);
    });
  });
});