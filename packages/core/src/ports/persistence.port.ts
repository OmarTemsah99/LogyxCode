import type { UploadRepository } from './upload.repository.js';
import type { BookmarkRepository } from './bookmark.repository.js';
import type {
  DocumentRepository,
  ProjectGraphReadPort,
} from './document.repository.js';
import type {
  FolderReadPort,
  MembershipReadPort,
  ProjectReadPort,
  UserProfilePort,
} from './workspace-read.port.js';

export interface CoreRepositories {
  readonly uploads: UploadRepository;
  readonly bookmarks: BookmarkRepository;
  readonly documents: DocumentRepository;
  readonly projects: ProjectReadPort;
  readonly folders: FolderReadPort;
  readonly memberships: MembershipReadPort;
  readonly users: UserProfilePort;
  readonly projectGraph: ProjectGraphReadPort;
}

export interface UnitOfWork {
  run<T>(work: (repos: CoreRepositories) => Promise<T>): Promise<T>;
}
