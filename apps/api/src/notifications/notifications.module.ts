import { Module } from '@nestjs/common';
import { NotificationService } from './notifications.service.js';
import { NotificationsResolver } from './notifications.resolver.js';
import { PrismaService } from '../prisma.service.js';

@Module({
  providers: [NotificationService, NotificationsResolver, PrismaService],
  exports: [NotificationService],
})
export class NotificationsModule {}
