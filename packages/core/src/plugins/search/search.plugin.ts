import { z } from 'zod';
import type { ActorContext } from '../../auth/actor-context.js';
import type {
  ActiveWorkspaceInfo,
  OrganizationEntity,
  ResolvedWorkspaceResource,
  WorkspaceContextSnapshot,
  WorkspacePinnedItem,
  WorkspaceSearchResult,
} from '../../domain/entities.js';
import { UnauthorizedError } from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import { looksLikeResourceId } from './search.helpers.js';

const searchEntityTypeSchema = z.enum([
  'project',
  'folder',
  'document',
  'ticket',
  'fokera',
]);

const resolveResourceTypeSchema = z.enum([
  'workspace',
  'project',
  'document',
  'ticket',
  'folder',
]);

const searchWorkspaceInputSchema = z.object({
  query: z.string(),
  workspaceId: z.string().min(1).optional(),
  type: searchEntityTypeSchema.optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

const resolveResourceInputSchema = z.object({
  hint: z.string(),
  type: resolveResourceTypeSchema,
  projectId: z.string().min(1).optional(),
  workspaceId: z.string().min(1).optional(),
});

const emptyInputSchema = z.object({});

function toActiveWorkspace(org: OrganizationEntity): ActiveWorkspaceInfo {
  return { id: org.id, name: org.name, slug: org.slug };
}

async function resolveTargetOrgIds(
  repos: CoreRepositories,
  userId: string,
  workspaceId?: string,
): Promise<string[]> {
  const orgs = await repos.organizations.listByUserId(userId);
  const orgIds = orgs.map((org) => org.id);
  if (workspaceId && !orgIds.includes(workspaceId)) {
    throw new UnauthorizedError(
      'Unauthorized: You are not a member of this workspace',
    );
  }
  return workspaceId ? [workspaceId] : orgIds;
}

async function resolveActiveWorkspace(
  repos: CoreRepositories,
  actor: ActorContext,
  orgs: OrganizationEntity[],
  orgIds: string[],
): Promise<ActiveWorkspaceInfo | null> {
  const latestOrgId =
    await repos.workspaceSearch.findLatestActiveOrganizationId(actor.userId);
  if (latestOrgId) {
    const org = await repos.organizations.findById(latestOrgId);
    if (org) {
      return toActiveWorkspace(org);
    }
  }

  const fallbackOrgId = actor.activeOrganizationId;
  if (fallbackOrgId && orgIds.includes(fallbackOrgId)) {
    const org = await repos.organizations.findById(fallbackOrgId);
    if (org) {
      return toActiveWorkspace(org);
    }
  }

  const firstOrg = orgs[0];
  return firstOrg ? toActiveWorkspace(firstOrg) : null;
}

async function loadPinnedItems(
  repos: CoreRepositories,
  userId: string,
): Promise<WorkspacePinnedItem[]> {
  const bookmarks = await repos.bookmarks.listByUser(userId);
  const pinned: WorkspacePinnedItem[] = [];
  for (const bookmark of bookmarks) {
    if (bookmark.document && bookmark.document.deletedAt === null) {
      pinned.push({
        id: bookmark.document.id,
        type: 'document',
        title: bookmark.document.name,
      });
      if (pinned.length === 10) {
        break;
      }
    }
  }
  return pinned;
}

export function createSearchPlugin(): LogyxPlugin {
  return {
    id: 'core.search',
    name: 'Logyx Search',
    version: '0.1.0',
    permissions: [
      'persistence:search',
      'persistence:organizations',
      'persistence:bookmarks',
    ],
    setup(ctx): void {
      const { repos } = ctx.adapters;

      ctx.registerQuery<
        z.infer<typeof searchWorkspaceInputSchema>,
        WorkspaceSearchResult[]
      >({
        name: 'search.workspace',
        inputSchema: searchWorkspaceInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          const targetOrgIds = await resolveTargetOrgIds(
            repos,
            actor.userId,
            input.workspaceId,
          );
          if (targetOrgIds.length === 0) {
            return [];
          }
          return repos.workspaceSearch.searchEntities({
            organizationIds: targetOrgIds,
            query: input.query,
            entityType: input.type,
            limit: input.limit ?? 20,
          });
        },
      });

      ctx.registerQuery<
        z.infer<typeof resolveResourceInputSchema>,
        ResolvedWorkspaceResource | null
      >({
        name: 'search.resolveResource',
        inputSchema: resolveResourceInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          const targetOrgIds = await resolveTargetOrgIds(
            repos,
            actor.userId,
            input.workspaceId,
          );
          if (targetOrgIds.length === 0) {
            return null;
          }
          return repos.workspaceSearch.resolveResource({
            organizationIds: targetOrgIds,
            hint: input.hint,
            type: input.type,
            projectId: input.projectId,
            treatAsId: looksLikeResourceId(input.hint),
          });
        },
      });

      ctx.registerQuery<
        z.infer<typeof emptyInputSchema>,
        WorkspaceContextSnapshot
      >({
        name: 'search.workspaceContext',
        inputSchema: emptyInputSchema,
        handler: async (_input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          const orgs = await repos.organizations.listByUserId(actor.userId);
          const orgIds = orgs.map((org) => org.id);
          const [activeWorkspace, recent, pinned] = await Promise.all([
            resolveActiveWorkspace(repos, actor, orgs, orgIds),
            repos.workspaceSearch.listRecentActivity({
              userId: actor.userId,
              organizationIds: orgIds,
            }),
            loadPinnedItems(repos, actor.userId),
          ]);
          return {
            active_workspace: activeWorkspace,
            recent,
            pinned,
          };
        },
      });
    },
  };
}
