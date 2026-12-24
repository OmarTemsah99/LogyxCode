export interface SearchDocument {
  id: string;
  workspaceId: string;
  projectId: string;
  entityType: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export interface SearchQuery {
  workspaceId: string;
  projectId?: string;
  entityTypes?: string[];
  query: string;
  limit?: number;
}

export interface SearchHit {
  id: string;
  entityType: string;
  title: string;
  snippet: string;
  score: number;
}

export interface SearchIndexPort {
  index(doc: SearchDocument): Promise<void>;
  remove(workspaceId: string, entityType: string, id: string): Promise<void>;
  search(query: SearchQuery): Promise<SearchHit[]>;
}
