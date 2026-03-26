import { Module } from '@nestjs/common';
import { FokeraService } from './fokera.service.js';
import { FokeraResolver } from './fokera.resolver.js';
import { ThoughtsBoardModule } from '../thoughts-board/thoughts-board.module.js';
import { PrismaModule } from '../prisma.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [ThoughtsBoardModule, PrismaModule, NotificationsModule],
  providers: [FokeraResolver, FokeraService],
  exports: [FokeraService],
})
export class FokeraModule {}
