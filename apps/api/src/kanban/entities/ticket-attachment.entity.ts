import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Upload } from '../../uploads/entities/upload.entity.js';

@ObjectType()
export class TicketAttachment {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  ticketId: string;

  @Field(() => String)
  uploadId: string;

  @Field(() => Upload)
  upload: Upload;
}
