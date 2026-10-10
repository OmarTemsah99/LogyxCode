import { Module } from '@nestjs/common';
import { FokeraService } from './fokera.service.js';
import { FokeraResolver } from './fokera.resolver.js';
import { ThoughtsBoardModule } from '../thoughts-board/thoughts-board.module.js';
import { Prisma8Module } from '../prisma8.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [ThoughtsBoardModule, Prisma8Module, NotificationsModule],
  providers: [FokeraResolver, FokeraService],
  exports: [FokeraService],
})
export class FokeraModule {}
