import { Module } from '@nestjs/common';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { Prisma8Module } from '../prisma8.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { DataloaderModule } from '../dataloader/dataloader.module.js';

@Module({
  imports: [Prisma8Module, NotificationsModule, DataloaderModule],
  providers: [ThoughtsBoardResolver, ThoughtsBoardService],
  exports: [ThoughtsBoardService],
})
export class ThoughtsBoardModule {}
