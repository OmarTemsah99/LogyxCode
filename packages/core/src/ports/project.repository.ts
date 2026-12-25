import type { ProjectEntity } from '../domain/entities.js';
import type { ProjectReadPort } from './workspace-read.port.js';

export interface ListProjectsParams {
  organizationId?: string;
  includeDeleted?: boolean;
  skip?: number;
  take?: number;
}

export interface CreateProjectRecordInput {
  id?: string;
  name: string;
  authorId: string;
  organizationId: string;
  position?: number;
}

export interface UpdateProjectRecordInput {
  name?: string;
  position?: number;
}

export interface ProjectRepository extends ProjectReadPort {
  findById(
    projectId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ProjectEntity | null>;
  list(params: ListProjectsParams): Promise<ProjectEntity[]>;
  countActiveByWorkspace(organizationId: string): Promise<number>;
  create(input: CreateProjectRecordInput): Promise<ProjectEntity>;
  update(projectId: string, patch: UpdateProjectRecordInput): Promise<ProjectEntity>;
  softDelete(projectId: string, deletedAt: Date): Promise<ProjectEntity>;
  restore(projectId: string): Promise<ProjectEntity>;
  listDeletedByWorkspace(organizationId: string, since: Date): Promise<ProjectEntity[]>;
  purgeExpired(cutoff: Date): Promise<number>;
  countActiveDocuments(projectId: string): Promise<number>;
  hardDelete(projectId: string): Promise<void>;
  deleteDeletedByAuthor(authorId: string): Promise<number>;
}
