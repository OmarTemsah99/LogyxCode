import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class OrganizationEntity {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => String)
  slug: string;

  @Field(() => String, { nullable: true })
  logo?: string;

  @Field(() => String, { nullable: true })
  metadata?: string;

  @Field(() => Date)
  createdAt: Date;
}
