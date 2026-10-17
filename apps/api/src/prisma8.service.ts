import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { prisma8 } from './lib/prisma8.js';

@Injectable()
export class Prisma8Service implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Prisma8Service.name);
  public readonly client = prisma8;
  public readonly orm = prisma8.orm;
  public readonly sql = prisma8.sql;
  public readonly transaction = prisma8.transaction.bind(prisma8);

  async onModuleInit(): Promise<void> {
    this.logger.log('Prisma 8 Service initialized successfully');
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.close();
    this.logger.log('Prisma 8 Service connection closed');
  }
}
