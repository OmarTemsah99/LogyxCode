import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DocumentsService } from './documents.service.js';

@Injectable()
export class DocumentsScheduler {
  constructor(private readonly documentsService: DocumentsService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const count = await this.documentsService.purgeExpiredDocuments();
    console.log(`Purged ${count} expired documents`);
  }
}
