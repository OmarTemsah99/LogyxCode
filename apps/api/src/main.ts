import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { Logger } from '@nestjs/common';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security Headers
  app.use(helmet());

  // Enable CORS securely
  app.enableCors({
    origin: process.env.FRONTEND_URL || true,
    credentials: true,
  });

  const port = process.env.PORT || 5000;
  await app.listen(port);

  Logger.log(
    `Application is running in ${process.env.NODE_ENV || 'development'} mode on port ${port}`,
    'NestApplication',
  );
}

bootstrap().catch((err) => {
  Logger.error('Application failed to start', err, 'Bootstrap');
  process.exit(1);
});
