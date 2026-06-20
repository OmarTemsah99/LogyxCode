import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DocumentsService } from './documents.service.js';
import { PresenceService } from './presence.service.js';

@Injectable()
export class DocumentsScheduler {
  private readonly logger = new Logger(DocumentsScheduler.name);

  constructor(
    private readonly documentsService: DocumentsService,
    private readonly presenceService: PresenceService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const docCount = await this.documentsService.purgeExpiredDocuments();
    if (docCount > 0) {
      this.logger.log(`Purged ${docCount} expired documents`);
    }

    const opCount =
      await this.documentsService.purgeExpiredDocumentOperations();
    if (opCount > 0) {
      this.logger.log(`Purged ${opCount} expired document operations`);
    }
  }

  @Cron('*/10 * * * * *')
  handlePresencePruning() {
    this.presenceService.pruneStalePresence().catch((err: unknown) => {
      this.logger.error('Presence pruning failed', err);
    });
  }
}
