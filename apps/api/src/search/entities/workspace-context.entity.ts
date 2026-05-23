import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class ActiveWorkspace {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => String)
  slug: string;
}

@ObjectType()
export class RecentItem {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  type: string; // 'document' | 'ticket'

  @Field(() => String)
  title: string;

  @Field(() => String)
  updatedAt: string;
}

@ObjectType()
export class PinnedItem {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  type: string; // 'document'

  @Field(() => String)
  title: string;
}

@ObjectType()
export class WorkspaceContextType {
  @Field(() => ActiveWorkspace, { nullable: true })
  active_workspace: ActiveWorkspace | null;

  @Field(() => [RecentItem])
  recent: RecentItem[];

  @Field(() => [PinnedItem])
  pinned: PinnedItem[];
}
