import type {
  KanbanTicketDetails,
  KanbanTicketEntity,
  KanbanTicketListItem,
  TicketPriority,
} from '../domain/entities.js';

export interface ListProjectTicketsOptions {
  includeDescription?: boolean;
  includeAuthor?: boolean;
  includeAssignees?: boolean;
  includeCounts?: boolean;
}

export interface CreateKanbanTicketRecordInput {
  id?: string;
  title: string;
  description?: unknown | null;
  priority?: TicketPriority;
  position: number;
  projectId: string;
  authorId: string;
  status: string;
  dueDate?: Date | null;
  completedAt?: Date | null;
}

export interface UpdateKanbanTicketRecordInput {
  title?: string;
  description?: unknown | null;
  priority?: TicketPriority;
  position?: number;
  status?: string;
  dueDate?: Date | null;
  completedAt?: Date | null;
}

export interface KanbanTicketRepository {
  findById(id: string): Promise<KanbanTicketEntity | null>;
  findByIdHydrated(id: string): Promise<KanbanTicketDetails | null>;
  listByProject(
    projectId: string,
    options?: ListProjectTicketsOptions,
  ): Promise<KanbanTicketListItem[]>;
  listCompletedCandidates(
    completedColumnIds: string[],
    statusPrefix?: string,
  ): Promise<KanbanTicketEntity[]>;
  getMaxPosition(projectId: string, status: string): Promise<number | null>;
  create(input: CreateKanbanTicketRecordInput): Promise<KanbanTicketEntity>;
  update(
    id: string,
    data: UpdateKanbanTicketRecordInput,
  ): Promise<KanbanTicketEntity>;
  delete(id: string): Promise<boolean>;
  deleteMany(ids: string[]): Promise<number>;
  deleteByProjectAndStatuses(
    projectId: string,
    statuses: string[],
  ): Promise<number>;
}
