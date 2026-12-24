import type {
  FolderSummary,
  MemberSummary,
  ProjectSummary,
  UserProfileSummary,
} from '../domain/entities.js';

export interface MembershipReadPort {
  findMember(
    organizationId: string,
    userId: string,
  ): Promise<MemberSummary | null>;
  listMembers(organizationId: string): Promise<MemberSummary[]>;
}

export interface ProjectReadPort {
  findById(projectId: string): Promise<ProjectSummary | null>;
  hardDelete(projectId: string): Promise<void>;
  deleteDeletedByAuthor(authorId: string): Promise<number>;
}

export interface FolderReadPort {
  findById(folderId: string): Promise<FolderSummary | null>;
  hardDelete(folderId: string): Promise<void>;
  deleteDeletedByAuthor(authorId: string): Promise<number>;
}

export interface UserProfilePort {
  findById(userId: string): Promise<UserProfileSummary | null>;
  updateImage(userId: string, imageUrl: string | null): Promise<void>;
}
