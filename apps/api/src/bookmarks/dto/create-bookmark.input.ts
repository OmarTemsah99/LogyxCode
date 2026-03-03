import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class CreateBookmarkInput {
  @Field()
  documentId: string;

  @Field()
  projectId: string;
}
