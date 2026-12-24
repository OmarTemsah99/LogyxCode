import type {
  ResolvedWorkspaceResource,
  WorkspaceRecentItem,
  WorkspaceResolveType,
  WorkspaceSearchEntityType,
  WorkspaceSearchResult,
} from '../domain/entities.js';

export interface SearchEntitiesParams {
  organizationIds: string[];
  query: string;
  entityType?: WorkspaceSearchEntityType;
  limit: number;
}

export interface ResolveResourceParams {
  organizationIds: string[];
  hint: string;
  type: WorkspaceResolveType;
  projectId?: string;
  treatAsId: boolean;
}

export interface ListRecentActivityParams {
  userId: string;
  organizationIds: string[];
  limitPerType?: number;
}

export interface WorkspaceSearchPort {
  searchEntities(
    params: SearchEntitiesParams,
  ): Promise<WorkspaceSearchResult[]>;
  resolveResource(
    params: ResolveResourceParams,
  ): Promise<ResolvedWorkspaceResource | null>;
  findLatestActiveOrganizationId(userId: string): Promise<string | null>;
  listRecentActivity(
    params: ListRecentActivityParams,
  ): Promise<WorkspaceRecentItem[]>;
}
