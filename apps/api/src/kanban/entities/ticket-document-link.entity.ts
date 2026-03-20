import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Document } from '../../documents/entities/document.entity.js';

@ObjectType()
export class TicketDocumentLink {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  ticketId: string;

  @Field(() => String)
  documentId: string;

  @Field(() => Document)
  document: Document;
}
