import './instrument.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Security Headers
  app.use(helmet());

  // Global Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Enable CORS securely
  const configuredOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',')
        .map((url) => url.trim())
        .filter(Boolean)
    : ['http://localhost:3000', 'http://localhost:3001'];

  const tauriOrigins = [
    'tauri://localhost',
    'http://tauri.localhost',
    'https://tauri.localhost',
  ];

  const devDesktopOrigins =
    process.env.NODE_ENV !== 'production'
      ? ['http://localhost:3010', 'http://127.0.0.1:3010']
      : [];

  const allowedOrigins = Array.from(
    new Set([...configuredOrigins, ...tauriOrigins, ...devDesktopOrigins]),
  );

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ['set-auth-token'],
  });

  const port = process.env.PORT || 8000;
  await app.listen(port, '0.0.0.0');

  Logger.log(
    `Application is running in ${process.env.NODE_ENV || 'development'} mode on port ${port}`,
    'NestApplication',
  );
}

bootstrap().catch((err) => {
  Logger.error('Application failed to start', err, 'Bootstrap');
  process.exit(1);
});
