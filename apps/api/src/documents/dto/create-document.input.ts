import { InputType, Field } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@InputType()
export class CreateDocumentInput {
  @Field(() => String)
  name: string;

  @Field(() => String, { nullable: true })
  rawContent?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  content?: any;

  @Field(() => String)
  projectId: string;

  @Field(() => String, { nullable: true })
  folderId?: string;
}
