// jest.setup.js — safe test-only defaults so `npm test` needs no env vars
// and no flags. CI and local .env files override these when they set the
// variables themselves (`??=` never clobbers an existing value).
//
// JWT_SECRET / JWT_EXPIRES_IN are required by AuthModule (via ConfigService)
// and GuardModule; DATABASE_URL / TEST_DATABASE_URL are required by
// PrismaService for e2e suites that share one test database.
process.env.JWT_SECRET ??= 'test-secret-do-not-use-in-production';
process.env.JWT_EXPIRES_IN ??= '7d';
process.env.DATABASE_URL ??=
  'postgresql://eventuser:eventpass@127.0.0.1:54329/eventdb?schema=public';
process.env.TEST_DATABASE_URL ??=
  'postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public';
process.env.BCRYPT_SALT_ROUNDS ??= '10';