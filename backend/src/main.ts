import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/exception/http-exception.filter';

/**
 * Fail fast at startup if JWT_SECRET is missing. Token signing/verification
 * cannot work without it, so there is no point booting the server.
 */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}

async function bootstrap() {
  requireEnv('JWT_SECRET');

  const app = await NestFactory.create(AppModule);

  // Global API prefix: every endpoint lives under /api.
  app.setGlobalPrefix('api');

  // ValidationPipe: strip non-whitelisted properties (e.g. a "role" field in
  // register) and reject them with 400 instead of silently ignoring them.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Consistent JSON error format: { statusCode, message, error }.
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();