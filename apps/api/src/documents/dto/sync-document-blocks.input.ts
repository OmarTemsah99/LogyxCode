import { InputType, Field, Int } from '@nestjs/graphql';
import { IsArray, IsInt, IsNotEmpty, IsString } from 'class-validator';
import { GraphQLJSON } from 'graphql-type-json';

@InputType()
export class SyncDocumentBlocksInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  docId: string;

  @Field(() => Int)
  @IsInt()
  clientVersion: number;

  @Field(() => [GraphQLJSON])
  @IsArray()
  changes: any[];
}
