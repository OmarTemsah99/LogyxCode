import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import {
  getRawPrisma8,
  hasPrisma8Instance,
  prisma8,
  type RawPrisma8Client,
} from './lib/prisma8.js';

@Injectable()
export class Prisma8Service implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Prisma8Service.name);

  public get client(): RawPrisma8Client {
    return prisma8;
  }

  public get orm(): RawPrisma8Client['orm'] {
    return prisma8.orm;
  }

  public get sql(): RawPrisma8Client['sql'] {
    return prisma8.sql;
  }

  public get transaction(): RawPrisma8Client['transaction'] {
    return prisma8.transaction;
  }

  async onModuleInit(): Promise<void> {
    this.logger.log('Prisma 8 Service initialized successfully');
  }

  async onModuleDestroy(): Promise<void> {
    if (hasPrisma8Instance()) {
      await getRawPrisma8().close();
      this.logger.log('Prisma 8 Service connection closed');
    }
  }
}
