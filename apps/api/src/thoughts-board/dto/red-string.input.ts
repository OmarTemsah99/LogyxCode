import { InputType, Field } from '@nestjs/graphql';

@InputType()
export class RedStringInput {
  @Field(() => String)
  id: string;

  @Field(() => String)
  fromFokeraId: string;

  @Field(() => String)
  toFokeraId: string;

  @Field(() => String, { nullable: true })
  sourceHandle?: string;

  @Field(() => String, { nullable: true })
  targetHandle?: string;
}
