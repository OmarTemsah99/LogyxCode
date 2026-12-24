import type {
  TicketAttachmentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
} from '@logyx/core/domain';
import type {
  IdGeneratorPort,
  TicketLinksRepository,
} from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';

export function createMysqlTicketLinksRepository(
  executor: MysqlExecutor,
  ids: IdGeneratorPort,
): TicketLinksRepository {
  return {
    async addAttachment(ticketId, uploadId): Promise<TicketAttachmentEntity> {
      const id = ids.cuid();
      await executor.execute(
        'INSERT INTO `TicketAttachment` (`id`, `ticketId`, `uploadId`) VALUES (?, ?, ?)',
        [id, ticketId, uploadId],
      );
      return { id, ticketId, uploadId };
    },

    async removeAttachment(ticketId, uploadId): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM `TicketAttachment` WHERE `ticketId` = ? AND `uploadId` = ?',
        [ticketId, uploadId],
      );
      return result.changes > 0;
    },

    async linkDocument(ticketId, documentId): Promise<TicketDocumentLinkEntity> {
      const id = ids.cuid();
      await executor.execute(
        'INSERT INTO `TicketDocumentLink` (`id`, `ticketId`, `documentId`) VALUES (?, ?, ?)',
        [id, ticketId, documentId],
      );
      return { id, ticketId, documentId };
    },

    async unlinkDocument(ticketId, documentId): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM `TicketDocumentLink` WHERE `ticketId` = ? AND `documentId` = ?',
        [ticketId, documentId],
      );
      return result.changes > 0;
    },

    async linkFokera(ticketId, fokeraId): Promise<TicketFokeraLinkEntity> {
      const id = ids.cuid();
      await executor.execute(
        'INSERT INTO `TicketFokeraLink` (`id`, `ticketId`, `fokeraId`) VALUES (?, ?, ?)',
        [id, ticketId, fokeraId],
      );
      return { id, ticketId, fokeraId };
    },

    async unlinkFokera(ticketId, fokeraId): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM `TicketFokeraLink` WHERE `ticketId` = ? AND `fokeraId` = ?',
        [ticketId, fokeraId],
      );
      return result.changes > 0;
    },
  };
}
