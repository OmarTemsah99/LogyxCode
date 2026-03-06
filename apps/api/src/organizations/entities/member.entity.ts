import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class MemberEntity {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  organizationId: string;

  @Field(() => String)
  userId: string;

  @Field(() => String, { nullable: true })
  email?: string | null;

  @Field(() => String)
  role: string;

  @Field(() => Date)
  createdAt: Date;
}
