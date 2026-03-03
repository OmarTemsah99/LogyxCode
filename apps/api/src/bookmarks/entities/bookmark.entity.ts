import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Document } from '../../documents/entities/document.entity.js';

@ObjectType()
export class Bookmark {
  @Field(() => ID)
  id: string;

  @Field()
  userId: string;

  @Field()
  documentId: string;

  @Field()
  projectId: string;

  @Field()
  createdAt: Date;

  @Field(() => Document)
  document: Document;
}
