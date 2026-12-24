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
}

export interface UnitOfWork {
  run<T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T>;
}
