import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class Folder {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => String)
  authorId: string;

  @Field(() => String)
  projectId: string;

  @Field(() => String, { nullable: true })
  parentId?: string;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;
}
