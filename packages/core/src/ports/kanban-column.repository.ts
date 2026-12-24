import type { KanbanColumnEntity } from '../domain/entities.js';

export interface CreateKanbanColumnInput {
  id?: string;
  name: string;
  projectId: string;
  position: number;
  color?: string | null;
}

export interface UpdateKanbanColumnInput {
  name?: string;
  color?: string | null;
  position?: number;
}

export interface ColumnPositionRange {
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
}

export interface KanbanColumnRepository {
  findById(id: string): Promise<KanbanColumnEntity | null>;
  listByProject(projectId: string): Promise<KanbanColumnEntity[]>;
  listAll(): Promise<KanbanColumnEntity[]>;
  getMaxPosition(projectId: string): Promise<number | null>;
  create(input: CreateKanbanColumnInput): Promise<KanbanColumnEntity>;
  update(
    id: string,
    data: UpdateKanbanColumnInput,
  ): Promise<KanbanColumnEntity>;
  shiftPositions(
    projectId: string,
    range: ColumnPositionRange,
    delta: 1 | -1,
  ): Promise<void>;
  delete(id: string): Promise<boolean>;
}
