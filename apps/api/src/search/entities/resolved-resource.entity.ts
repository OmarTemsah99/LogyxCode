import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class ResolvedResource {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;
}
