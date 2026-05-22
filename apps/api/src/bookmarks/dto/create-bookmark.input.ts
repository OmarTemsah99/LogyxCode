import { InputType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';

@InputType()
export class CreateBookmarkInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  documentId: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  projectId: string;
}
