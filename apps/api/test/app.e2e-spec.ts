import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import {
  describe,
  it,
  beforeEach,
  afterEach,
  expect,
  jest,
} from '@jest/globals';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { Prisma8Service } from './../src/prisma8.service.js';

describe('AppResolver (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    process.env.PROJECT_URL = process.env.PROJECT_URL || 'http://localhost';
    // Use environment variables for secrets, falling back to mock values for testing.
    // These mock values must NEVER be used in production or secure environments.
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      'mock-supabase-service-role-key-for-testing';
    process.env.BETTER_AUTH_SECRET =
      process.env.BETTER_AUTH_SECRET ||
      'mock-better-auth-secret-key-for-testing-only';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(Prisma8Service)
      .useValue({
        onModuleInit: jest.fn(),
        onModuleDestroy: jest.fn(),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.getHttpAdapter().get('/', (req, res) => res.send('Hello World!'));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('/graphql (POST) hello', () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    return request(app.getHttpServer())
      .post('/graphql')
      .send({ query: '{ hello }' })
      .expect(200)
      .expect((res) => {
        expect(res.body.data.hello).toBe('Hello World!');
      });
  });
});
