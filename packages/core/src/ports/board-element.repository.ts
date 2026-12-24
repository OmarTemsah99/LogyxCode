import type { BoardElementEntity } from '../domain/entities.js';

export interface CreateBoardElementRecordInput {
  id?: string;
  thoughtsBoardId: string;
  type: string;
  parentId?: string | null;
  index: string;
  data: Record<string, unknown>;
  version: number;
  versionNonce: number;
  seq: number;
  isDeleted: boolean;
  createdById?: string | null;
}

export interface UpdateBoardElementRecordInput {
  type?: string;
  parentId?: string | null;
  index?: string;
  data?: Record<string, unknown>;
  version?: number;
  versionNonce?: number;
  seq?: number;
  isDeleted?: boolean;
}

export interface BoardElementRepository {
  listByBoard(thoughtsBoardId: string): Promise<BoardElementEntity[]>;
  create(input: CreateBoardElementRecordInput): Promise<BoardElementEntity>;
  createMany(
    inputs: CreateBoardElementRecordInput[],
  ): Promise<BoardElementEntity[]>;
  update(
    id: string,
    patch: UpdateBoardElementRecordInput,
  ): Promise<BoardElementEntity>;
  deleteById(id: string): Promise<void>;
  deleteByBoard(thoughtsBoardId: string): Promise<number>;
}
