import { Field, InputType } from '@nestjs/graphql';

@InputType()
export class ReorderProjectItem {
  @Field()
  id: string;

  @Field()
  position: number;
}

@InputType()
export class ReorderProjectsInput {
  @Field(() => [ReorderProjectItem])
  projects: ReorderProjectItem[];
}
