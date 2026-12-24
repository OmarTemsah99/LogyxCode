import { Field, ID, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class PluginInfoType {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => String)
  version!: string;

  @Field(() => Boolean)
  enabled!: boolean;

  @Field(() => [String])
  permissions!: string[];

  @Field(() => [String])
  commands!: string[];

  @Field(() => [String])
  queries!: string[];
}
