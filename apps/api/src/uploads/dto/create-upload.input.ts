import { registerEnumType, InputType, Field, Int } from '@nestjs/graphql';
import { UploadContext } from '../../common/enums/db-enums.js';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

registerEnumType(UploadContext, { name: 'UploadContext' });

@InputType()
export class CreateUploadInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  key: string;

  @Field(() => UploadContext)
  @IsEnum(UploadContext as object)
  context: UploadContext;

  @Field()
  @IsString()
  @IsNotEmpty()
  filename: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  mimeType: string;

  @Field(() => Int)
  @IsNumber()
  size: number;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  documentId?: string;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  projectId?: string;
}

@InputType()
export class GetUploadUrlInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  filename: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  mimeType: string;

  @Field(() => Int)
  @IsNumber()
  size: number;

  @Field(() => UploadContext)
  @IsEnum(UploadContext as object)
  context: UploadContext;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  workspaceId?: string;
}
