import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = process.env.PORT || 5000;
  await app.listen(port);

  Logger.log(
    `Application is running in development mode on port ${port}`,
    'NestApplication',
  );
}

bootstrap().catch((err) => {
  Logger.error('Application failed to start', err, 'Bootstrap');
  process.exit(1);
});
