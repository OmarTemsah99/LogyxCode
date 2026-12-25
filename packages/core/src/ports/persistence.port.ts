import type { UploadRepository } from './upload.repository.js';
import type { BookmarkRepository } from './bookmark.repository.js';
import type {
  DocumentRepository,
  ProjectGraphReadPort,
} from './document.repository.js';
import type { UserRepository } from './user.repository.js';
import type { ApiKeyRepository } from './api-key.repository.js';
import type {
  MembershipRepository,
  OrganizationRepository,
} from './organization.repository.js';
import type { ProjectRepository } from './project.repository.js';
import type { FolderRepository } from './folder.repository.js';
import type { ThoughtsBoardRepository } from './thoughts-board.repository.js';
import type { BoardElementRepository } from './board-element.repository.js';
import type { FokeraRepository } from './fokera.repository.js';
import type { ThoughtBubbleRepository } from './thought-bubble.repository.js';
import type { KanbanColumnRepository } from './kanban-column.repository.js';
import type { KanbanTicketRepository } from './kanban-ticket.repository.js';
import type { TicketCollaborationRepository } from './ticket-collaboration.repository.js';
import type { TicketLinksRepository } from './ticket-links.repository.js';
import type { NotificationRepository } from './notification.repository.js';
import type { WorkspaceSearchPort } from './workspace-search.port.js';
import type { EntityBatchReadPort } from './entity-batch.port.js';
import type { SyncRepository } from './sync.repository.js';
import type { PluginRecordRepository } from './plugin-record.repository.js';

export interface CoreRepositories {
  readonly uploads: UploadRepository;
  readonly bookmarks: BookmarkRepository;
  readonly documents: DocumentRepository;
  readonly projects: ProjectRepository;
  readonly folders: FolderRepository;
  readonly memberships: MembershipRepository;
  readonly organizations: OrganizationRepository;
  readonly users: UserRepository;
  readonly apiKeys: ApiKeyRepository;
  readonly projectGraph: ProjectGraphReadPort;
  readonly thoughtsBoards: ThoughtsBoardRepository;
  readonly boardElements: BoardElementRepository;
  readonly fokeras: FokeraRepository;
  readonly thoughtBubbles: ThoughtBubbleRepository;
  readonly kanbanColumns: KanbanColumnRepository;
  readonly kanbanTickets: KanbanTicketRepository;
  readonly ticketCollaboration: TicketCollaborationRepository;
  readonly ticketLinks: TicketLinksRepository;
  readonly notifications: NotificationRepository;
  readonly workspaceSearch: WorkspaceSearchPort;
  readonly entityBatch: EntityBatchReadPort;
  readonly sync: SyncRepository;
  readonly pluginRecords: PluginRecordRepository;
}

export interface UnitOfWork {
  run<T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T>;
}
