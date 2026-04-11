import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
(global as any).require = require;

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import express from 'express';
import { AppModule } from './app.module.js';

/**
 * Bootstraps the NestJS application.
 */
async function bootstrap() {
  /**
   * We disable the default body parser because some modules (like Better Auth)
   * or specific endpoints might need the raw body, and we manually configure
   * express json/urlencoded pipes below with specific limits.
   */
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Required for Render/Proxies to detect the correct protocol (HTTPS)
  const expressApp = app.getHttpAdapter().getInstance();
  (expressApp as any).set('trust proxy', 1);

  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  app.enableCors({
    origin: [
      process.env.FRONTEND_URL || 'http://localhost:3001',
      'http://localhost:3000', // Common alternative port
    ].filter(Boolean),
    credentials: true,
  });
  const port = process.env.PORT || 5000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}

void bootstrap();
