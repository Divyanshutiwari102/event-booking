import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../common/prisma/prisma.service';
import { AppModule } from '../app.module';
import { configureApp } from '../app-config';
import request from 'supertest';

// E2E tests run against the separate test database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public';

const UI_ORIGIN = 'http://localhost:5173';
const UNKNOWN_ORIGIN = 'http://evil.example.com';

async function truncateTables(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "User" RESTART IDENTITY CASCADE;',
  );
}

async function initApp(corsOrigins?: string) {
  const previous = process.env.CORS_ORIGINS;
  if (corsOrigins === undefined) {
    delete process.env.CORS_ORIGINS;
  } else {
    process.env.CORS_ORIGINS = corsOrigins;
  }
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return {
    app,
    restore: () => {
      if (previous === undefined) {
        delete process.env.CORS_ORIGINS;
      } else {
        process.env.CORS_ORIGINS = previous;
      }
    },
  };
}

describe('CORS (e2e)', () => {
  describe('when CORS_ORIGINS is unset (default origin)', () => {
    let app: INestApplication;
    let restore: () => void;
    let token: string;

    beforeAll(async () => {
      const { app: testApp, restore: r } = await initApp(undefined);
      app = testApp;
      restore = r;
    });

    // (Re)create the token's user before every test: afterEach truncates the
    // User table, and a token for a deleted user is now rejected with 401.
    beforeEach(async () => {
      const user = await app.get(PrismaService).user.create({
        data: { email: 'user@cors.test', name: 'User', password: 'x', role: 'USER' },
        select: { id: true },
      });
      token = (await app.get(JwtService).sign({ sub: user.id, email: 'user@cors.test', role: 'USER' }));
    });

    afterEach(async () => {
      await truncateTables(app.get(PrismaService));
    });

    afterAll(async () => {
      restore();
      await app.close();
    });

    it('allows http://localhost:5173 and echoes it as Access-Control-Allow-Origin', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/events')
        .set('Origin', UI_ORIGIN)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(response.headers['access-control-allow-origin']).toBe(UI_ORIGIN);
    });

    it('does not echo unknown origins', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/events')
        .set('Origin', UNKNOWN_ORIGIN)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('when CORS_ORIGINS is comma-separated', () => {
    let app: INestApplication;
    let restore: () => void;
    let token: string;

    beforeAll(async () => {
      const { app: testApp, restore: r } = await initApp(`${UNKNOWN_ORIGIN},${UI_ORIGIN}`);
      app = testApp;
      restore = r;
    });

    // (Re)create the token's user before every test: afterEach truncates the
    // User table, and a token for a deleted user is now rejected with 401.
    beforeEach(async () => {
      const user = await app.get(PrismaService).user.create({
        data: { email: 'user@cors2.test', name: 'User', password: 'x', role: 'USER' },
        select: { id: true },
      });
      token = (await app.get(JwtService).sign({ sub: user.id, email: 'user@cors2.test', role: 'USER' }));
    });

    afterEach(async () => {
      await truncateTables(app.get(PrismaService));
    });

    afterAll(async () => {
      restore();
      await app.close();
    });

    it('echoes each listed origin back as Access-Control-Allow-Origin', async () => {
      for (const origin of [UNKNOWN_ORIGIN, UI_ORIGIN]) {
        const response = await request(app.getHttpServer())
          .get('/api/events')
          .set('Origin', origin)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        expect(response.headers['access-control-allow-origin']).toBe(origin);
      }
    });

    it('does not echo unlisted origins', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/events')
        .set('Origin', 'http://other.example.com')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
