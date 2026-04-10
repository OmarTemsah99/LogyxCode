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
import { PrismaService } from './../src/prisma.service.js';

describe('AppResolver (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    process.env.PROJECT_URL = 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret';
    process.env.BETTER_AUTH_SECRET = 'secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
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
