import { InputType, Field, PartialType } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';
import { CreateFolderInput } from './create-folder.input.js';

@InputType()
export class UpdateFolderInput extends PartialType(CreateFolderInput) {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  id: string;
}
