import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app-config';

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
  configureApp(app);

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();