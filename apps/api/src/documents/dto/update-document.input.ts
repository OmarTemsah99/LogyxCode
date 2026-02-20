import { InputType, Field, ID } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@InputType()
export class UpdateDocumentInput {
  @Field(() => String, { nullable: true })
  name?: string;

  @Field(() => ID)
  id: string;

  @Field(() => String, { nullable: true })
  rawContent?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  content?: any;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  folderId?: string;
}
