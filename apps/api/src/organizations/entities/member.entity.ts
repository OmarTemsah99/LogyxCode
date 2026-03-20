import { ObjectType, Field, ID } from '@nestjs/graphql';
import { User } from '../../users/entities/user.entity.js';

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

  @Field(() => User, { nullable: true })
  user?: User;
}
