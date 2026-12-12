import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/exception/http-exception.filter';

/**
 * Configure the Nest application exactly once, in one place:
 *
 * - global /api prefix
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