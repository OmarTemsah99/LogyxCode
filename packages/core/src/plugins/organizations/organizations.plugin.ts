import { z } from 'zod';
import { assertWorkspaceRole } from '../../auth/workspace-policy.js';
import type {
  MemberWithUser,
  OrganizationEntity,
  StoredPlanMetadata,
  WorkspacePlanStatus,
} from '../../domain/entities.js';
import { NotFoundError, UnauthorizedError } from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';
import type { HmacSignerPort } from '../../ports/crypto.port.js';
import {
  buildEntitlementPayload,
  createWebCryptoHmacSigner,
} from './plan-signer.js';
import {
  DEFAULT_PLAN_CACHE_TTL_MS,
  buildQuotasForTier,
  computeTrialOrFreeStatus,
  isVerifiedFounderIdentity,
  parseOrganizationMetadata,
  verifySignedPlan,
  type FounderConfig,
  type PlanIdentity,
} from './workspace-plan.logic.js';

export interface OrganizationsPluginOptions {
  readonly signer?: HmacSignerPort;
  readonly getMasterSecret?: () => string | undefined;
  readonly getFounderConfig?: () => FounderConfig;
  readonly planCacheTtlMs?: number;
}

const emptyInputSchema = z.object({});

const idInputSchema = z.object({
  id: z.string().min(1),
});

const organizationIdInputSchema = z.object({
  organizationId: z.string().min(1),
});

const getMembershipInputSchema = z.object({
  organizationId: z.string().min(1),
  userId: z.string().min(1).optional(),
});

const getPlanStatusInputSchema = z.object({
  workspaceId: z.string().min(1),
  sessionUser: z
    .object({
      id: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      emailVerified: z.boolean().nullable().optional(),
    })
    .optional(),
});

const issueSignedPlanInputSchema = z.object({
  workspaceId: z.string().min(1),
  tier: z.enum(['PRO', 'TEAM', 'FOUNDER_UNLIMITED']),
  expiresAt: z.string().min(1).default('never'),
  externalSubscriptionId: z.string().min(1).optional(),
});

const clearPlanCacheInputSchema = z.object({
  workspaceId: z.string().min(1).optional(),
});

const DEFAULT_FOUNDER_CONFIG: FounderConfig = { userIds: [], userEmails: [] };

export function createOrganizationsPlugin(
  options: OrganizationsPluginOptions = {},
): LogyxPlugin {
  const signer =
    options.signer ?? createWebCryptoHmacSigner(options.getMasterSecret);
  const getFounderConfig = options.getFounderConfig ?? (() => DEFAULT_FOUNDER_CONFIG);
  const cacheTtlMs = options.planCacheTtlMs ?? DEFAULT_PLAN_CACHE_TTL_MS;
  const planStatusCache = new Map<
    string,
    { data: WorkspacePlanStatus; expiresAtMs: number }
  >();

  const clearWorkspaceCache = (workspaceId?: string): void => {
    if (!workspaceId) {
      planStatusCache.clear();
      return;
    }
    const prefix = `${workspaceId}:`;
    for (const key of planStatusCache.keys()) {
      if (key.startsWith(prefix)) {
        planStatusCache.delete(key);
      }
    }
  };

  return {
    id: 'core.organizations',
    name: 'Logyx Organizations',
    version: '0.1.0',
    permissions: ['persistence:organizations'],
    setup(ctx): void {
      const { organizations, memberships } = ctx.adapters.repos;

      const issueSignedPlan = async (
        workspaceId: string,
        tier: 'PRO' | 'TEAM' | 'FOUNDER_UNLIMITED',
        expiresAt: string,
        externalSubscriptionId?: string,
      ): Promise<StoredPlanMetadata> => {
        const org = await organizations.findById(workspaceId);
        if (!org) {
          throw new NotFoundError('Workspace not found');
        }
        const metadata = parseOrganizationMetadata(org.metadata);
        const payload = buildEntitlementPayload(workspaceId, tier, expiresAt);
        const signature = await signer.sign(payload);
        const plan: StoredPlanMetadata = {
          tier,
          expiresAt,
          ...(externalSubscriptionId ? { externalSubscriptionId } : {}),
          signature,
        };
        await organizations.updateMetadata(
          workspaceId,
          JSON.stringify({ ...metadata, plan }),
        );
        clearWorkspaceCache(workspaceId);
        return plan;
      };

      const resolvePlanStatus = async (
        workspaceId: string,
        identity: PlanIdentity | undefined,
      ): Promise<WorkspacePlanStatus> => {
        const nowMs = ctx.adapters.clock.now().getTime();
        const cacheKey = `${workspaceId}:${identity?.id ?? 'anon'}:${identity?.emailVerified ? '1' : '0'}`;
        const cached = planStatusCache.get(cacheKey);
        if (cached && cached.expiresAtMs > nowMs) {
          return cached.data;
        }

        const org = await organizations.findById(workspaceId);
        if (!org) {
          throw new NotFoundError('Workspace not found');
        }

        const metadata = parseOrganizationMetadata(org.metadata);
        let storedPlan = metadata.plan as StoredPlanMetadata | undefined;
        let verifiedTier = await verifySignedPlan(signer, workspaceId, storedPlan, nowMs);

        if (
          isVerifiedFounderIdentity(identity, getFounderConfig()) &&
          verifiedTier !== 'FOUNDER_UNLIMITED'
        ) {
          storedPlan = await issueSignedPlan(
            workspaceId,
            'FOUNDER_UNLIMITED',
            'never',
          );
          verifiedTier = await verifySignedPlan(signer, workspaceId, storedPlan, nowMs);
        }

        const status = verifiedTier
          ? buildQuotasForTier(workspaceId, verifiedTier, false, 0, null)
          : computeTrialOrFreeStatus(workspaceId, org.createdAt, nowMs);

        planStatusCache.set(cacheKey, {
          data: status,
          expiresAtMs: nowMs + cacheTtlMs,
        });
        return status;
      };

      ctx.registerQuery<z.infer<typeof emptyInputSchema>, OrganizationEntity[]>({
        name: 'organizations.listMine',
        inputSchema: emptyInputSchema,
        handler: async (_input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          return organizations.listByUserId(actor.userId);
        },
      });

      ctx.registerQuery<z.infer<typeof idInputSchema>, OrganizationEntity | null>({
        name: 'organizations.getById',
        inputSchema: idInputSchema,
        handler: async (input, actor) => {
          if (!actor) {
            throw new UnauthorizedError('Unauthorized');
          }
          await assertWorkspaceRole(memberships, input.id, actor, 'viewer');
          return organizations.findById(input.id);
        },
      });

      ctx.registerQuery<z.infer<typeof organizationIdInputSchema>, MemberWithUser[]>({
        name: 'organizations.listMembers',
        inputSchema: organizationIdInputSchema,
        handler: async (input) => {
          const members = await memberships.listMembers(input.organizationId);
          return members.map((member) => ({
            ...member,
            email: member.email || member.user?.email || null,
          }));
        },
      });

      ctx.registerQuery<z.infer<typeof getMembershipInputSchema>, MemberWithUser | null>({
        name: 'organizations.getMembership',
        inputSchema: getMembershipInputSchema,
        handler: async (input, actor) => {
          const userId = input.userId ?? actor?.userId;
          if (!userId) {
            throw new UnauthorizedError('Unauthorized');
          }
          return memberships.findMember(input.organizationId, userId);
        },
      });

      ctx.registerQuery<z.infer<typeof getPlanStatusInputSchema>, WorkspacePlanStatus>({
        name: 'organizations.getPlanStatus',
        inputSchema: getPlanStatusInputSchema,
        handler: async (input, actor) => {
          const identity: PlanIdentity | undefined =
            input.sessionUser ??
            (actor
              ? {
                  id: actor.userId,
                  email: actor.email ?? null,
                  emailVerified: actor.emailVerified ?? false,
                }
              : undefined);
          return resolvePlanStatus(input.workspaceId, identity);
        },
      });

      ctx.registerCommand<z.infer<typeof idInputSchema>, OrganizationEntity>({
        name: 'organizations.delete',
        inputSchema: idInputSchema,
        handler: async (input, actor) => {
          await assertWorkspaceRole(memberships, input.id, actor, 'owner', {
            forbiddenMessage: 'Only workspace owners are authorized for this action',
          });
          clearWorkspaceCache(input.id);
          const deleted = await organizations.delete(input.id);
          if (!deleted) {
            throw new NotFoundError('Workspace not found');
          }
          return deleted;
        },
      });

      ctx.registerCommand<z.infer<typeof issueSignedPlanInputSchema>, StoredPlanMetadata>({
        name: 'organizations.issueSignedPlan',
        inputSchema: issueSignedPlanInputSchema,
        handler: async (input) =>
          issueSignedPlan(
            input.workspaceId,
            input.tier,
            input.expiresAt,
            input.externalSubscriptionId,
          ),
      });

      ctx.registerCommand<z.infer<typeof clearPlanCacheInputSchema>, boolean>({
        name: 'organizations.clearPlanStatusCache',
        inputSchema: clearPlanCacheInputSchema,
        handler: async (input) => {
          clearWorkspaceCache(input.workspaceId);
          return true;
        },
      });
    },
  };
}
