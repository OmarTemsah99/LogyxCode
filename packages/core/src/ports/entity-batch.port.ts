import type {
  FokeraEntity,
  ThoughtBubbleEntity,
} from '../domain/entities.js';

export interface EntityBatchReadPort {
  findFokerasByBubbleIds(bubbleIds: string[]): Promise<FokeraEntity[]>;
  findSubBubblesByBubbleIds(
    bubbleIds: string[],
  ): Promise<ThoughtBubbleEntity[]>;
  findFokerasByBoardIds(boardIds: string[]): Promise<FokeraEntity[]>;
  findBubblesByBoardIds(boardIds: string[]): Promise<ThoughtBubbleEntity[]>;
  countActiveDocumentsByProjectIds(
    projectIds: string[],
  ): Promise<Record<string, number>>;
}
