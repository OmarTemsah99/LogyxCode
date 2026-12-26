import { InputType, Field, Float, ID, Int } from '@nestjs/graphql';
import { GraphQLJSON } from 'graphql-type-json';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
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

@InputType()
export class UpdateBoardPresenceInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  boardId: string;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  cursorX?: number | null;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  cursorY?: number | null;

  @Field(() => [String], { defaultValue: [] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedIds?: string[];

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  color?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  chatMessage?: string | null;
}
