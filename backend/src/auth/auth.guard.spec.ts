import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { GuardModule } from '../../test/guards/guard.module';
import request from 'supertest';

/**
 * Proves the auth guards via a test-only controller (kept under test/,
 * not mounted in AppModule):
 *
 *   no token             -> 401
 *   USER on admin route  -> 403
 *   ADMIN on admin route -> 200
 */
describe('Auth guards (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [GuardModule],
    }).compile();
    app = moduleRef.createNestApplication();
    jwt = moduleRef.get(JwtService);
    await app.init();
  });

  afterAll(async () => {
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
});