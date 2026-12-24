import type {
  DocumentEntity,
  DocumentGraphEntity,
} from '../../domain/entities.js';
import type { CryptoPort } from '../../ports/crypto.port.js';
import type { ProjectReadPort } from '../../ports/workspace-read.port.js';

export interface DocumentCaches {
  readonly graphCache: Map<
    string,
    { data: DocumentGraphEntity; expiresAt: number }
  >;
  readonly publicDocCache: Map<
    string,
    { data: DocumentEntity; expiresAt: number }
  >;
  readonly projectOrgCache: Map<string, string>;
}

export function createDocumentCaches(): DocumentCaches {
  return {
    graphCache: new Map(),
    publicDocCache: new Map(),
    projectOrgCache: new Map(),
  };
}

export function clearGraphCacheForProject(
  caches: DocumentCaches,
  projectId?: string | null,
): void {
  if (!projectId) {
    caches.graphCache.clear();
    return;
  }
  for (const key of caches.graphCache.keys()) {
    if (key.startsWith(`${projectId}:`)) {
      caches.graphCache.delete(key);
    }
  }
}

export function clearPublicCacheForToken(
  caches: DocumentCaches,
  shareToken?: string | null,
): void {
  if (shareToken) {
    caches.publicDocCache.delete(shareToken);
    return;
  }
  caches.publicDocCache.clear();
}

export async function resolveOrgIdForProject(
  projects: ProjectReadPort,
  caches: DocumentCaches,
  projectId: string | undefined | null,
): Promise<string | null> {
  if (!projectId) {
    return null;
  }
  const cached = caches.projectOrgCache.get(projectId);
  if (cached) {
    return cached;
  }
  const project = await projects.findById(projectId);
  if (project?.organizationId) {
    caches.projectOrgCache.set(projectId, project.organizationId);
    return project.organizationId;
  }
  return null;
}

export async function encryptDocumentFields<T extends Record<string, unknown>>(
  crypto: CryptoPort,
  projects: ProjectReadPort,
  caches: DocumentCaches,
  projectId: string | undefined | null,
  data: T,
): Promise<T> {
  const orgId = await resolveOrgIdForProject(projects, caches, projectId);
  if (!orgId) {
    return data;
  }

  const next: Record<string, unknown> = { ...data };
  if (next.content !== undefined && next.content !== null) {
    next.content = await crypto.encryptJson(
      'org',
      orgId,
      'Document.content',
      next.content,
    );
  }
  if (typeof next.rawContent === 'string' && next.rawContent.length > 0) {
    next.rawContent = await crypto.encryptText(
      'org',
      orgId,
      'Document.rawContent',
      next.rawContent,
    );
  }
  return next as T;
}

export async function decryptDocumentEntity(
  crypto: CryptoPort,
  projects: ProjectReadPort,
  caches: DocumentCaches,
  doc: DocumentEntity | null,
): Promise<DocumentEntity | null> {
  if (!doc) {
    return null;
  }
  const orgId = await resolveOrgIdForProject(projects, caches, doc.projectId);
  if (!orgId) {
    return doc;
  }

  const content =
    doc.content !== undefined && doc.content !== null
      ? await crypto.decryptJson('org', orgId, 'Document.content', doc.content)
      : doc.content;
  const rawContent =
    typeof doc.rawContent === 'string'
      ? await crypto.decryptText(
          'org',
          orgId,
          'Document.rawContent',
          doc.rawContent,
        )
      : doc.rawContent;

  return {
    ...doc,
    content,
    rawContent,
  };
}
