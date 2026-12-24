import type { ThoughtBubbleEntity } from '../domain/entities.js';

export interface CreateThoughtBubbleRecordInput {
  id?: string;
  thoughtsBoardId: string;
  label?: string | null;
  color?: string | null;
  positionX: number;
  positionY: number;
  width?: number;
  height?: number;
  thoughtBubbleId?: string | null;
}

export interface UpdateThoughtBubbleRecordInput {
  label?: string | null;
  color?: string | null;
  positionX?: number;
  positionY?: number;
  width?: number;
  height?: number;
  thoughtBubbleId?: string | null;
}

export interface ThoughtBubbleRepository {
  findById(id: string): Promise<ThoughtBubbleEntity | null>;
  findByIds(ids: string[]): Promise<ThoughtBubbleEntity[]>;
  listByBoard(thoughtsBoardId: string): Promise<ThoughtBubbleEntity[]>;
  create(input: CreateThoughtBubbleRecordInput): Promise<ThoughtBubbleEntity>;
  createMany(
    inputs: CreateThoughtBubbleRecordInput[],
  ): Promise<ThoughtBubbleEntity[]>;
  update(
    id: string,
    patch: UpdateThoughtBubbleRecordInput,
  ): Promise<ThoughtBubbleEntity>;
  clearParentReference(parentIds: string[]): Promise<number>;
  deleteById(id: string): Promise<void>;
  deleteByIds(ids: string[]): Promise<number>;
  deleteByBoard(thoughtsBoardId: string): Promise<number>;
}
