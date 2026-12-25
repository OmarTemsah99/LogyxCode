import type {
  GraphQLExecuteFn,
  McpRequestContext,
  McpResourceResolvers,
  ResolvedResource,
  WorkspaceContext,
} from './types.js';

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

const RESOLVE_RESOURCE_QUERY = `
  query ResolveResource($hint: String!, $type: String!, $workspaceId: String, $projectId: String) {
    resolveResource(hint: $hint, type: $type, workspaceId: $workspaceId, projectId: $projectId) {
      id
      name
    }
  }
`;

export function createResourceResolvers(
  gqlRequest: GraphQLExecuteFn,
): McpResourceResolvers {
  async function resolveByType(
    hint: string,
    type: 'workspace' | 'project' | 'document' | 'ticket' | 'folder',
    extra?: McpRequestContext,
    scope?: { workspaceId?: string; projectId?: string },
  ): Promise<ResolvedResource | null> {
    if (looksLikeId(hint)) {
      return { id: hint, name: hint };
    }
    const data = await gqlRequest<{ resolveResource: ResolvedResource | null }>(
      RESOLVE_RESOURCE_QUERY,
      {
        hint,
        type,
        workspaceId: scope?.workspaceId,
        projectId: scope?.projectId,
      },
      extra,
    );
    return data.resolveResource;
  }

  return {
    resolveWorkspace(hint, _userId, extra) {
      return resolveByType(hint, 'workspace', extra);
    },
    resolveProject(hint, _userId, workspaceId, extra) {
      return resolveByType(hint, 'project', extra, { workspaceId });
    },
    resolveDocument(hint, _userId, projectId, extra) {
      return resolveByType(hint, 'document', extra, { projectId });
    },
    async resolveTicket(hint, _userId, projectId, extra) {
      const resolved = await resolveByType(hint, 'ticket', extra, {
        projectId,
      });
      return resolved ? { id: resolved.id, title: resolved.name } : null;
    },
    resolveFolder(hint, _userId, projectId, extra) {
      return resolveByType(hint, 'folder', extra, { projectId });
    },
    async buildWorkspaceContext(_userId, extra): Promise<WorkspaceContext> {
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
    },
  };
}
