import { gqlRequest } from './graphql-client.js';
import { type RequestContext } from './auth.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ResolvedResource {
  id: string;
  name: string;
}

export interface WorkspaceContext {
  active_workspace: { id: string; name: string; slug: string } | null;
  recent: Array<{
    id: string;
    type: 'document' | 'ticket';
    title: string;
    updatedAt: string;
  }>;
  pinned: Array<{ id: string; type: 'document'; title: string }>;
}

// ---------------------------------------------------------------------------
// CUID / UUID heuristic — used to decide whether to resolve or pass through
// ---------------------------------------------------------------------------

const CUID_RE = /^c[a-z0-9]{24,}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Better Auth IDs are 32-char alphanumeric strings */
const BETTER_AUTH_ID_RE = /^[A-Za-z0-9]{24,}$/;

/**
 * Returns true when the string looks like a database-generated identifier
 * (CUID, UUID, or Better Auth 32-char ID) — meaning it should NOT be resolved.
 */
export function looksLikeId(value: string): boolean {
  return (
    CUID_RE.test(value) || UUID_RE.test(value) || BETTER_AUTH_ID_RE.test(value)
  );
}

// ---------------------------------------------------------------------------
// GraphQL-backed resolvers
// ---------------------------------------------------------------------------

export async function resolveWorkspace(
  hint: string,
  userId: string,
  extra?: RequestContext,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    return { id: hint, name: hint };
  }
  const query = `
    query ResolveWorkspace($hint: String!, $type: String!) {
      resolveResource(hint: $hint, type: $type) {
        id
        name
      }
    }
  `;
  const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
    query,
    { hint, type: 'workspace' },
    extra,
  );
  return data.resolveResource;
}

export async function resolveProject(
  hint: string,
  userId: string,
  workspaceId?: string,
  extra?: RequestContext,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    return { id: hint, name: hint };
  }
  const query = `
    query ResolveProject($hint: String!, $type: String!, $workspaceId: String) {
      resolveResource(hint: $hint, type: $type, workspaceId: $workspaceId) {
        id
        name
      }
    }
  `;
  const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
    query,
    { hint, type: 'project', workspaceId },
    extra,
  );
  return data.resolveResource;
}

export async function resolveDocument(
  hint: string,
  userId: string,
  projectId?: string,
  extra?: RequestContext,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    return { id: hint, name: hint };
  }
  const query = `
    query ResolveDocument($hint: String!, $type: String!, $projectId: String) {
      resolveResource(hint: $hint, type: $type, projectId: $projectId) {
        id
        name
      }
    }
  `;
  const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
    query,
    { hint, type: 'document', projectId },
    extra,
  );
  return data.resolveResource;
}

export async function resolveTicket(
  hint: string,
  userId: string,
  projectId?: string,
  extra?: RequestContext,
): Promise<{ id: string; title: string } | null> {
  if (looksLikeId(hint)) {
    return { id: hint, title: hint };
  }
  const query = `
    query ResolveTicket($hint: String!, $type: String!, $projectId: String) {
      resolveResource(hint: $hint, type: $type, projectId: $projectId) {
        id
        name
      }
    }
  `;
  const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
    query,
    { hint, type: 'ticket', projectId },
    extra,
  );
  return data.resolveResource
    ? { id: data.resolveResource.id, title: data.resolveResource.name }
    : null;
}

export async function resolveFolder(
  hint: string,
  userId: string,
  projectId?: string,
  extra?: RequestContext,
): Promise<{ id: string; name: string } | null> {
  if (looksLikeId(hint)) {
    return { id: hint, name: hint };
  }
  const query = `
    query ResolveFolder($hint: String!, $type: String!, $projectId: String) {
      resolveResource(hint: $hint, type: $type, projectId: $projectId) {
        id
        name
      }
    }
  `;
  const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
    query,
    { hint, type: 'folder', projectId },
    extra,
  );
  return data.resolveResource;
}

export async function buildWorkspaceContext(
  userId: string,
  extra?: RequestContext,
): Promise<WorkspaceContext> {
  const query = `
    query GetWorkspaceContext {
      workspaceContext {
        active_workspace {
          id
          name
          slug
        }
        recent {
          id
          type
          title
          updatedAt
        }
        pinned {
          id
          type
          title
        }
      }
    }
  `;
  const data = await gqlRequest<{ workspaceContext: WorkspaceContext }>(
    query,
    {},
    extra,
  );
  return data.workspaceContext;
}
