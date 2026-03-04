import { InputType, Field, PartialType } from '@nestjs/graphql';
import { CreateUploadInput } from './create-upload.input.js';
import { IsString, IsNotEmpty } from 'class-validator';

@InputType()
export class UpdateUploadInput extends PartialType(CreateUploadInput) {
  @Field()
  @IsString()
  @IsNotEmpty()
  id: string;
}
