import { Module } from '@nestjs/common';
import { NotificationService } from './notifications.service.js';
import { NotificationsResolver } from './notifications.resolver.js';

@Module({
  providers: [NotificationService, NotificationsResolver],
  exports: [NotificationService],
})
export class NotificationsModule {}
