import type {
  TicketAttachmentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
} from '@logyx/core/domain';
import type { TicketLinksRepository } from '@logyx/core/ports';
import {
  mapTicketAttachmentEntity,
  mapTicketDocumentLinkEntity,
  mapTicketFokeraLinkEntity,
} from '../types/mappers.js';
import {
  deleteAndReturn,
  type Prisma8ClientLike,
  type Prisma8QueryChain,
} from '../types/prisma8-client.js';

async function deleteMatching(
  makeChain: () => Prisma8QueryChain,
): Promise<boolean> {
  return (await deleteAndReturn(makeChain(), makeChain())) !== null;
}

export function createPrismaTicketLinksRepository(
  client: Prisma8ClientLike,
): TicketLinksRepository {
  const attachments =
    (): Prisma8ClientLike['orm']['public']['TicketAttachment'] =>
      client.orm.public.TicketAttachment;
  const docLinks =
    (): Prisma8ClientLike['orm']['public']['TicketDocumentLink'] =>
      client.orm.public.TicketDocumentLink;
  const fokeraLinks =
    (): Prisma8ClientLike['orm']['public']['TicketFokeraLink'] =>
      client.orm.public.TicketFokeraLink;

  return {
    async addAttachment(
      ticketId: string,
      uploadId: string,
    ): Promise<TicketAttachmentEntity> {
      const row = await attachments().create({ ticketId, uploadId });
      return mapTicketAttachmentEntity(row);
    },

    async removeAttachment(
      ticketId: string,
      uploadId: string,
    ): Promise<boolean> {
      return deleteMatching(() =>
        attachments()
          .where((a) => a.ticketId.eq(ticketId))
          .where((a) => a.uploadId.eq(uploadId)),
      );
    },

    async linkDocument(
      ticketId: string,
      documentId: string,
    ): Promise<TicketDocumentLinkEntity> {
      const row = await docLinks().create({ ticketId, documentId });
      return mapTicketDocumentLinkEntity(row);
    },

    async unlinkDocument(
      ticketId: string,
      documentId: string,
    ): Promise<boolean> {
      return deleteMatching(() =>
        docLinks()
          .where((l) => l.ticketId.eq(ticketId))
          .where((l) => l.documentId.eq(documentId)),
      );
    },

    async linkFokera(
      ticketId: string,
      fokeraId: string,
    ): Promise<TicketFokeraLinkEntity> {
      const row = await fokeraLinks().create({ ticketId, fokeraId });
      return mapTicketFokeraLinkEntity(row);
    },

    async unlinkFokera(ticketId: string, fokeraId: string): Promise<boolean> {
      return deleteMatching(() =>
        fokeraLinks()
          .where((l) => l.ticketId.eq(ticketId))
          .where((l) => l.fokeraId.eq(fokeraId)),
      );
    },
  };
}
