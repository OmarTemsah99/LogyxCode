import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FoldersService } from './folders.service.js';

@Injectable()
export class FoldersScheduler {
  constructor(private readonly foldersService: FoldersService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const count = await this.foldersService.purgeExpiredFolders();
    console.log(`Purged ${count} expired folders`);
  }
}
