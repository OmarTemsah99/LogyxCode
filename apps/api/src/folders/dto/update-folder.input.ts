import { InputType, Field, PartialType } from '@nestjs/graphql';
import { CreateFolderInput } from './create-folder.input.js';

@InputType()
export class UpdateFolderInput extends PartialType(CreateFolderInput) {
  @Field(() => String)
  id: string;
}
