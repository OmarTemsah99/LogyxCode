import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class CreateFolderInput {
  @Field(() => String)
  name: string;

  @Field(() => String)
  projectId: string;

  @Field(() => String, { nullable: true })
  parentId?: string;
}
