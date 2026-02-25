import { ObjectType, Field, Int, ID } from '@nestjs/graphql';
import { Document } from './document.entity.js';

@ObjectType()
export class DocumentGraphNode {
  @Field(() => ID)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => Int)
  linkCount: number;
}

@ObjectType()
export class DocumentGraphEdge {
  @Field(() => String)
  sourceId: string;

  @Field(() => String)
  targetId: string;
}

@ObjectType()
export class DocumentGraph {
  @Field(() => [DocumentGraphNode])
  nodes: DocumentGraphNode[];

  @Field(() => [DocumentGraphEdge])
  edges: DocumentGraphEdge[];
}
