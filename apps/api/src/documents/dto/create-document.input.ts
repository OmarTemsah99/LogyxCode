import { InputType, Field } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@InputType()
export class CreateDocumentInput {
  @Field(() => String, { nullable: true })
  rawContent?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  content?: any;
}
