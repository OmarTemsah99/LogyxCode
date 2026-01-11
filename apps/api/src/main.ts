import { NestFactory } from '@nestjs/core';
import cors from 'cors';

import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { getAuth } from './lib/auth.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  // Get the underlying Express app
  const expressApp = app.getHttpAdapter().getInstance();

  // Initialize auth and mount handler dynamically
  const auth = await getAuth();
  const { toNodeHandler } = await import('better-auth/node');

  // Apply CORS to express app explicitly before auth handler
  // This ensures preflight checks work even for the raw express handler
  expressApp.use(
    '/api/auth',
    cors({
      origin: process.env.FRONTEND_URL || 'http://localhost:3001',
      credentials: true,
    }),
  );

  // Mount Better Auth handler BEFORE body parsers
  // Use regex to match all auth routes without stripping path
  expressApp.all(/\/api\/auth\/.*/, toNodeHandler(auth));

  // Manually consume body for other routes (e.g. GraphQL)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const express = require('express');
  expressApp.use(express.json());
  expressApp.use(express.urlencoded({ extended: true }));

  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe());
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3001',
    credentials: true,
  });
  await app.listen(5000);
}

void bootstrap();
