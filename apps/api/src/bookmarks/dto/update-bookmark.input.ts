import { CreateBookmarkInput } from './create-bookmark.input.js';
import { InputType, Field, Int, PartialType } from '@nestjs/graphql';
import { IsInt, IsNotEmpty } from 'class-validator';

@InputType()
export class UpdateBookmarkInput extends PartialType(CreateBookmarkInput) {
  @Field(() => Int)
  @IsInt()
  @IsNotEmpty()
  id: number;
}
