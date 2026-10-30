import { ObjectType, Field, Int, ID } from '@nestjs/graphql';

@ObjectType()
export class DocumentGraphNode {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => Int)
  linkCount: number;

  @Field(() => String, { defaultValue: 'DOCUMENT' })
  kind: string;

  @Field(() => String, { nullable: true })
  elementId?: string;
}

@ObjectType()
export class DocumentGraphEdge {
  @Field(() => String)
  sourceId: string;

  @Field(() => String)
  targetId: string;

  @Field(() => String, { defaultValue: 'DOC_TO_DOC' })
  relation?: string;
}

@ObjectType()
export class DocumentGraph {
  @Field(() => [DocumentGraphNode])
  nodes: DocumentGraphNode[];

  @Field(() => [DocumentGraphEdge])
  edges: DocumentGraphEdge[];
}
