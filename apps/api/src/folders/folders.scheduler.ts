import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FoldersService } from './folders.service.js';

@Injectable()
export class FoldersScheduler {
  private readonly logger = new Logger(FoldersScheduler.name);

  constructor(private readonly foldersService: FoldersService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const count = await this.foldersService.purgeExpiredFolders();
    this.logger.log(`Purged ${count} expired folders`);
  }
}
