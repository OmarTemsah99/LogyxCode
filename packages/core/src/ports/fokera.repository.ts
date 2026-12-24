import type { FokeraEntity } from '../domain/entities.js';

export interface ListFokerasByWorkspaceParams {
  organizationId: string;
  projectId?: string;
  includeContent?: boolean;
}

export interface CreateFokeraRecordInput {
  id?: string;
  thoughtsBoardId: string;
  elementId?: string | null;
  name?: string | null;
  content?: unknown;
  positionX: number;
  positionY: number;
  width?: number;
  height?: number;
  color?: string | null;
  thoughtBubbleId?: string | null;
}

export interface UpdateFokeraRecordInput {
  elementId?: string | null;
  name?: string | null;
  content?: unknown;
  positionX?: number;
  positionY?: number;
  width?: number;
  height?: number;
  color?: string | null;
  thoughtBubbleId?: string | null;
}

export interface FokeraRepository {
  findById(id: string): Promise<FokeraEntity | null>;
  findByIds(ids: string[]): Promise<FokeraEntity[]>;
  findByElementId(elementId: string): Promise<FokeraEntity | null>;
  findByElementIds(elementIds: string[]): Promise<FokeraEntity[]>;
  listByBoard(thoughtsBoardId: string): Promise<FokeraEntity[]>;
  listByWorkspace(params: ListFokerasByWorkspaceParams): Promise<FokeraEntity[]>;
  create(input: CreateFokeraRecordInput): Promise<FokeraEntity>;
  createMany(inputs: CreateFokeraRecordInput[]): Promise<FokeraEntity[]>;
  update(id: string, patch: UpdateFokeraRecordInput): Promise<FokeraEntity>;
  clearBubbleReference(bubbleIds: string[]): Promise<number>;
  deleteById(id: string): Promise<void>;
  deleteByIds(ids: string[]): Promise<number>;
  deleteByElementId(elementId: string): Promise<void>;
  deleteByBoard(thoughtsBoardId: string): Promise<number>;
  deleteByBubbleIds(bubbleIds: string[]): Promise<number>;
}
