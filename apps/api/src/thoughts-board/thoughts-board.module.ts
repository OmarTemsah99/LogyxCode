import { Module } from '@nestjs/common';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { PrismaModule } from '../prisma.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { DataloaderModule } from '../dataloader/dataloader.module.js';

@Module({
  imports: [PrismaModule, NotificationsModule, DataloaderModule],
  providers: [ThoughtsBoardResolver, ThoughtsBoardService],
  exports: [ThoughtsBoardService],
})
export class ThoughtsBoardModule {}
