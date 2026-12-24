import type { BoardType, ThoughtsBoardEntity } from '../domain/entities.js';

export interface CreateThoughtsBoardRecordInput {
  id?: string;
  type: BoardType;
  projectId?: string | null;
  userId?: string | null;
  isPublic?: boolean;
  shareToken?: string | null;
  strings?: unknown;
  seq?: number;
  engineVersion?: number;
}

export interface UpdateThoughtsBoardRecordInput {
  isPublic?: boolean;
  shareToken?: string | null;
  strings?: unknown;
  seq?: number;
  engineVersion?: number;
}

export interface ThoughtsBoardRepository {
  findById(id: string): Promise<ThoughtsBoardEntity | null>;
  findByIds(ids: string[]): Promise<ThoughtsBoardEntity[]>;
  findByProjectId(projectId: string): Promise<ThoughtsBoardEntity | null>;
  findPersonalByUserId(userId: string): Promise<ThoughtsBoardEntity | null>;
  findByShareToken(shareToken: string): Promise<ThoughtsBoardEntity | null>;
  create(input: CreateThoughtsBoardRecordInput): Promise<ThoughtsBoardEntity>;
  update(
    id: string,
    patch: UpdateThoughtsBoardRecordInput,
  ): Promise<ThoughtsBoardEntity>;
}
