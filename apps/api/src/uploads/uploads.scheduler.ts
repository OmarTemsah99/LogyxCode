import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { UploadsService } from './uploads.service.js';

@Injectable()
export class UploadsScheduler {
  private readonly logger = new Logger(UploadsScheduler.name);

  constructor(private readonly uploadsService: UploadsService) {}

  // Run every day at midnight to purge uploads older than 3 days
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleCron() {
    this.logger.log('Starting daily purge of expired uploads...');
    try {
      const purgedCount = await this.uploadsService.purgeExpiredUploads();
      this.logger.log(`Successfully purged ${purgedCount} expired upload(s).`);
    } catch (error) {
      this.logger.error('Failed to purge expired uploads', error);
    }
  }
}
