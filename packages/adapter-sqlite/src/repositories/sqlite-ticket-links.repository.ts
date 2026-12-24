import type {
  TicketAttachmentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
} from '@logyx/core/domain';
import type { IdGeneratorPort, TicketLinksRepository } from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';

export function createSqliteTicketLinksRepository(
  executor: SqliteExecutor,
  ids: IdGeneratorPort,
): TicketLinksRepository {
  return {
    async addAttachment(
      ticketId: string,
      uploadId: string,
    ): Promise<TicketAttachmentEntity> {
      const entity: TicketAttachmentEntity = {
        id: ids.cuid(),
        ticketId,
        uploadId,
      };
      await executor.execute(
        'INSERT INTO "TicketAttachment" ("id", "ticketId", "uploadId") VALUES (?, ?, ?)',
        [entity.id, entity.ticketId, entity.uploadId],
      );
      return entity;
    },

    async removeAttachment(
      ticketId: string,
      uploadId: string,
    ): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "TicketAttachment" WHERE "ticketId" = ? AND "uploadId" = ?',
        [ticketId, uploadId],
      );
      return result.changes > 0;
    },

    async linkDocument(
      ticketId: string,
      documentId: string,
    ): Promise<TicketDocumentLinkEntity> {
      const entity: TicketDocumentLinkEntity = {
        id: ids.cuid(),
        ticketId,
        documentId,
      };
      await executor.execute(
        'INSERT INTO "TicketDocumentLink" ("id", "ticketId", "documentId") VALUES (?, ?, ?)',
        [entity.id, entity.ticketId, entity.documentId],
      );
      return entity;
    },

    async unlinkDocument(
      ticketId: string,
      documentId: string,
    ): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "TicketDocumentLink" WHERE "ticketId" = ? AND "documentId" = ?',
        [ticketId, documentId],
      );
      return result.changes > 0;
    },

    async linkFokera(
      ticketId: string,
      fokeraId: string,
    ): Promise<TicketFokeraLinkEntity> {
      const entity: TicketFokeraLinkEntity = {
        id: ids.cuid(),
        ticketId,
        fokeraId,
      };
      await executor.execute(
        'INSERT INTO "TicketFokeraLink" ("id", "ticketId", "fokeraId") VALUES (?, ?, ?)',
        [entity.id, entity.ticketId, entity.fokeraId],
      );
      return entity;
    },

    async unlinkFokera(ticketId: string, fokeraId: string): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "TicketFokeraLink" WHERE "ticketId" = ? AND "fokeraId" = ?',
        [ticketId, fokeraId],
      );
      return result.changes > 0;
    },
  };
}
