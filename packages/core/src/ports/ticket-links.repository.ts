import type {
  TicketAttachmentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
} from '../domain/entities.js';

export interface TicketLinksRepository {
  addAttachment(
    ticketId: string,
    uploadId: string,
  ): Promise<TicketAttachmentEntity>;
  removeAttachment(ticketId: string, uploadId: string): Promise<boolean>;
  linkDocument(
    ticketId: string,
    documentId: string,
  ): Promise<TicketDocumentLinkEntity>;
  unlinkDocument(ticketId: string, documentId: string): Promise<boolean>;
  linkFokera(
    ticketId: string,
    fokeraId: string,
  ): Promise<TicketFokeraLinkEntity>;
  unlinkFokera(ticketId: string, fokeraId: string): Promise<boolean>;
}
