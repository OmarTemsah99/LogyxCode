import { InputType, Field, Int } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';

@InputType()
export class SyncDocumentBlocksInput {
  @Field(() => String)
  docId: string;

  @Field(() => Int)
  clientVersion: number;

  @Field(() => [GraphQLJSON])
  changes: any[];
}
