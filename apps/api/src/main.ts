import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
(global as any).require = require;

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import express from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  /**
   * Body parser is disabled here because Better Auth and some endpoints need
   * control over raw body parsing. We configure json/urlencoded manually below.
   */
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Required for Render (and any reverse proxy) to correctly detect the
  // incoming protocol as HTTPS — without this, cookies may be set as
  // non-secure even on a live HTTPS deployment.
  const expressApp = app.getHttpAdapter().getInstance();
  (expressApp as any).set('trust proxy', 1);

  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  const isProd = process.env.NODE_ENV === 'production';

  const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:3001',
    'http://localhost:3000',
  ].filter(Boolean) as string[];

  app.enableCors({
    origin: allowedOrigins,
    // credentials: true is required so the browser sends cookies on
    // cross-origin requests (frontend on localhost / Vercel → API on Render).
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cookie'],
  });

  const port = process.env.PORT || 5000;
  await app.listen(port);
  console.log(
    `Application is running in ${isProd ? 'production' : 'development'} mode on port ${port}`,
  );
}

void bootstrap();
