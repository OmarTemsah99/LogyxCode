import type {
  TicketAttachmentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
} from '@logyx/core/domain';
import type { IdGeneratorPort, TicketLinksRepository } from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapTicketAttachmentEntity,
  mapTicketDocumentLinkEntity,
  mapTicketFokeraLinkEntity,
  sessionOptions,
  type TicketAttachmentDoc,
  type TicketDocumentLinkDoc,
  type TicketFokeraLinkDoc,
} from './types.js';

export function createMongoTicketLinksRepository(
  db: Db,
  ids: IdGeneratorPort,
  session?: ClientSession,
): TicketLinksRepository {
  const attachments = db.collection<TicketAttachmentDoc>(MONGO_COLLECTIONS.ticketAttachments);
  const documentLinks = db.collection<TicketDocumentLinkDoc>(
    MONGO_COLLECTIONS.ticketDocumentLinks,
  );
  const fokeraLinks = db.collection<TicketFokeraLinkDoc>(MONGO_COLLECTIONS.ticketFokeraLinks);
  const opts = sessionOptions(session);

  return {
    async addAttachment(ticketId, uploadId): Promise<TicketAttachmentEntity> {
      const doc: TicketAttachmentDoc = {
        _id: ids.cuid(),
        ticketId,
        uploadId,
      };
      await attachments.insertOne(doc, opts);
      return mapTicketAttachmentEntity(doc);
    },

    async removeAttachment(ticketId, uploadId): Promise<boolean> {
      const result = await attachments.deleteOne({ ticketId, uploadId }, opts);
      return result.deletedCount > 0;
    },

    async linkDocument(ticketId, documentId): Promise<TicketDocumentLinkEntity> {
      const doc: TicketDocumentLinkDoc = {
        _id: ids.cuid(),
        ticketId,
        documentId,
      };
      await documentLinks.insertOne(doc, opts);
      return mapTicketDocumentLinkEntity(doc);
    },

    async unlinkDocument(ticketId, documentId): Promise<boolean> {
      const result = await documentLinks.deleteOne({ ticketId, documentId }, opts);
      return result.deletedCount > 0;
    },

    async linkFokera(ticketId, fokeraId): Promise<TicketFokeraLinkEntity> {
      const doc: TicketFokeraLinkDoc = {
        _id: ids.cuid(),
        ticketId,
        fokeraId,
      };
      await fokeraLinks.insertOne(doc, opts);
      return mapTicketFokeraLinkEntity(doc);
    },

    async unlinkFokera(ticketId, fokeraId): Promise<boolean> {
      const result = await fokeraLinks.deleteOne({ ticketId, fokeraId }, opts);
      return result.deletedCount > 0;
    },
  };
}
