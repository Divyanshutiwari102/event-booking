import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/exception/http-exception.filter';

/**
 * Default CORS origin: the Vite dev server running on port 5173.
 * CORS_ORIGINS may hold a comma-separated list of allowed origins; each
 * matching origin is echoed back as Access-Control-Allow-Origin, while
 * unknown origins get no such header (requests are still rejected by the
 * auth guards when they require authentication).
 */
const DEFAULT_CORS_ORIGIN = 'http://localhost:5173';

function parseCorsOrigins(value?: string): string[] {
  return (value ?? process.env.CORS_ORIGINS ?? DEFAULT_CORS_ORIGIN)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Configure the Nest application exactly once, in one place:
 *
 * - global /api prefix
 * - CORS: allowed origins come from CORS_ORIGINS (comma-separated,
 *   default http://localhost:5173); unknown origins are not reflected
 *   back and credentials are enabled so the frontend can send
 *   Authorization headers cross-origin
 * - whitelisting ValidationPipe (rejects non-whitelisted fields, e.g. a "role"
 *   field in register, with 400)
 * - consistent JSON error filter: { statusCode, message, error }
 *
 * main.ts and every e2e test harness use this so tests exercise the real
 * application configuration, not a hand-rolled approximation of it.
 */
export function configureApp(app: INestApplication): void {
  // Global API prefix: every endpoint lives under /api.
  app.setGlobalPrefix('api');

  // CORS must be registered before routes are hit; enableCors installs the
  // cors middleware globally so every response carries the right headers.
  app.enableCors({
    origin: parseCorsOrigins(),
    credentials: true,
  });

  // ValidationPipe: strip non-whitelisted properties and reject them with 400
  // instead of silently ignoring them.
  app.useGlobalPipes(
    new ValidationPipe({
      // transform: true runs explicit @Transform decorators; implicit
      // conversion (enableImplicitConversion) is deliberately OFF so that
      // fields like booking "tickets" can reject numeric strings ("2") with
      // 400 instead of silently coercing them to numbers.
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Consistent JSON error format: { statusCode, message, error }.
  app.useGlobalFilters(new HttpExceptionFilter());
}