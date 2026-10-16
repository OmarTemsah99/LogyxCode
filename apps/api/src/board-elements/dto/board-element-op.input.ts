import { InputType, Field, ID, Int } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

@InputType()
export class BoardElementOpInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  id: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  type: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  parentId?: string | null;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  index: string;

  @Field(() => GraphQLJSON)
  @IsObject()
  data: Record<string, unknown>;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  version: number;

  @Field(() => Int)
  @IsInt()
  versionNonce: number;

  @Field(() => Boolean, { defaultValue: false })
  @IsBoolean()
  isDeleted: boolean;
}
