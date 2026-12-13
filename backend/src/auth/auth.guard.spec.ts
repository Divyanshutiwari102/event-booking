import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma/prisma.service';
import { GuardModule } from '../../test/guards/guard.module';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';

// GuardModule instantiates PrismaService, which connects on module init.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public';

/**
 * Proves the auth guards via a test-only controller (kept under test/,
 * not mounted in AppModule):
 *
 *   no token             -> 401
 *   USER on admin route  -> 403
 *   ADMIN on admin route -> 200
 *   token for a missing user -> 401
 */
describe('Auth guards (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [GuardModule],
    }).compile();
    app = moduleRef.createNestApplication();
    jwt = moduleRef.get(JwtService);
    prisma = moduleRef.get(PrismaService);
    await app.init();

    // The existing tests sign tokens with fixed sub values, so those users
    // must exist in the database for the guard to let them through.
    const passwordHash = await bcrypt.hash('password123', 10);
    await prisma.user.create({
      data: { id: 'user-1', email: 'u@e.com', name: 'Alice', password: passwordHash, role: 'USER' },
    });
    await prisma.user.create({
      data: { id: 'admin-1', email: 'a@e.com', name: 'Admin', password: passwordHash, role: 'ADMIN' },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: ['user-1', 'admin-1'] } } });
    await app.close();
  });

  let base: ReturnType<typeof request>;

  beforeAll(async () => {
    base = request(app.getHttpServer());
  });

  it('rejects a request with no bearer token -> 401', async () => {
    const res = await base.get('/guard/me');
    expect(res.status).toBe(401);
  });

  it('rejects a USER on an admin route -> 403', async () => {
    const token = jwt.sign({ sub: 'user-1', email: 'u@e.com', role: 'USER' });
    const res = await base.get('/guard/admin').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('allows ADMIN on an admin route -> 200', async () => {
    const token = jwt.sign({ sub: 'admin-1', email: 'a@e.com', role: 'ADMIN' });
    const res = await base.get('/guard/admin').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects a valid token for a user missing from the database -> 401', async () => {
    const token = jwt.sign({ sub: 'ghost-user', email: 'ghost@example.com', role: 'USER' });
    const res = await base.get('/guard/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      statusCode: 401,
      message: 'User not found',
      error: 'Unauthorized',
    });
  });
});