import { ObjectType, Field } from '@nestjs/graphql';

@ObjectType()
export class DocumentUpdatedEvent {
  @Field()
  documentId: string;

  @Field()
  updatedBy: string;
}
