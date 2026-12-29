import { InputType, Field, Float, ID, Int } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import { GraphQLJSON } from 'graphql-type-json';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';

@InputType()
export class BoardElementTransformInput {
  @Field(() => ID)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  id: string;

  @Field(() => Float)
  @IsNumber()
  x: number;

  @Field(() => Float)
  @IsNumber()
  y: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  width?: number | null;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  height?: number | null;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  angle?: number | null;
}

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

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  clientId?: string | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  presenceSeq?: number | null;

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

  @Field(() => [BoardElementTransformInput], { nullable: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BoardElementTransformInput)
  liveTransforms?: BoardElementTransformInput[] | null;
}
