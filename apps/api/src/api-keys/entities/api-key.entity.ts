import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class ApiKey {
  @Field(() => ID)
  id: string;

  @Field()
  name: string;

  @Field()
  prefix: string;

  @Field({ nullable: true })
  lastUsedAt?: Date;

  @Field()
  createdAt: Date;

  @Field({ nullable: true })
  expiresAt?: Date;

  @Field()
  userId: string;
}

@ObjectType()
export class ApiKeyWithPlaintext extends ApiKey {
  @Field()
  key: string;
}
