import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import {
  signHmacTag,
  verifyHmacTag,
} from '../common/crypto/envelope-cipher.js';
import type { WorkspacePlanStatusEntity } from './entities/workspace-plan.entity.js';

export type PlanTier =
  | 'FREE'
  | 'PRO_TRIAL'
  | 'PRO'
  | 'TEAM'
  | 'FOUNDER_UNLIMITED';

const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
const UNLIMITED_QUOTA = 999_999;

interface StoredPlanMetadata {
  readonly tier?: PlanTier;
  readonly expiresAt?: string;
  readonly externalSubscriptionId?: string;
  readonly signature?: string;
}

function parseMetadata(raw: string | null | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function isVerifiedFounderIdentity(user?: {
  id?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}): boolean {
  if (!user) return false;
  const env = process.env as Record<string, string | undefined>;

  const rawIds = (env.FOUNDER_USER_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (user.id && rawIds.includes(user.id)) {
    return true;
  }

  if (user.emailVerified !== true || !user.email) {
    return false;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  const rawEmails = (env.FOUNDER_USER_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return rawEmails.includes(normalizedEmail);
}

export function buildEntitlementPayload(
  workspaceId: string,
  tier: PlanTier,
  expiresAt: string,
): string {
  return `lyx:plan:v1:${workspaceId}:${tier}:${expiresAt}`;
}

@Injectable()
export class WorkspacePlanService {
  constructor(private readonly prisma8: Prisma8Service) {}

  async issueSignedPlanEntitlement(
    workspaceId: string,
    tier: 'PRO' | 'TEAM' | 'FOUNDER_UNLIMITED',
    expiresAt: string = 'never',
    externalSubscriptionId?: string,
  ): Promise<StoredPlanMetadata> {
    const org = await this.prisma8.orm.public.Organization.first({
      id: workspaceId,
    });
    if (!org) {
      throw new NotFoundException('Workspace not found');
    }

    const metadata = parseMetadata(org.metadata);
    const payload = buildEntitlementPayload(workspaceId, tier, expiresAt);
    const signature = signHmacTag(payload);
    const plan: StoredPlanMetadata = {
      tier,
      expiresAt,
      ...(externalSubscriptionId ? { externalSubscriptionId } : {}),
      signature,
    };

    await this.prisma8.orm.public.Organization.where({
      id: workspaceId,
    }).updateFirst({
      metadata: JSON.stringify({ ...metadata, plan }),
    });

    return plan;
  }

  verifySignedPlan(
    workspaceId: string,
    plan: StoredPlanMetadata | undefined,
  ): PlanTier | null {
    if (!plan?.tier || !plan.signature) return null;
    if (
      plan.tier !== 'PRO' &&
      plan.tier !== 'TEAM' &&
      plan.tier !== 'FOUNDER_UNLIMITED'
    ) {
      return null;
    }
    const expiresAt = plan.expiresAt ?? 'never';
    const payload = buildEntitlementPayload(workspaceId, plan.tier, expiresAt);
    if (!verifyHmacTag(payload, plan.signature)) {
      return null;
    }
    if (expiresAt !== 'never') {
      const expMs = new Date(expiresAt).getTime();
      if (Number.isFinite(expMs) && Date.now() > expMs) {
        return null;
      }
    }
    return plan.tier;
  }

  async getWorkspacePlanStatus(
    workspaceId: string,
    sessionUser?: {
      id?: string | null;
      email?: string | null;
      emailVerified?: boolean | null;
    },
  ): Promise<WorkspacePlanStatusEntity> {
    const org = await this.prisma8.orm.public.Organization.first({
      id: workspaceId,
    });
    if (!org) {
      throw new NotFoundException('Workspace not found');
    }

    const metadata = parseMetadata(org.metadata);
    let storedPlan = metadata.plan as StoredPlanMetadata | undefined;

    if (
      isVerifiedFounderIdentity(sessionUser) &&
      this.verifySignedPlan(workspaceId, storedPlan) !== 'FOUNDER_UNLIMITED'
    ) {
      storedPlan = await this.issueSignedPlanEntitlement(
        workspaceId,
        'FOUNDER_UNLIMITED',
        'never',
      );
    }

    const verifiedPaidTier = this.verifySignedPlan(workspaceId, storedPlan);
    if (verifiedPaidTier) {
      return this.buildQuotasForTier(
        workspaceId,
        verifiedPaidTier,
        false,
        0,
        null,
      );
    }

    const createdAtMs = org.createdAt
      ? new Date(org.createdAt as string).getTime()
      : Date.now();
    const trialEndsAtMs = createdAtMs + TRIAL_DURATION_MS;
    const remainingMs = trialEndsAtMs - Date.now();
    const isTrialActive = remainingMs > 0;
    const trialDaysRemaining = isTrialActive
      ? Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))
      : 0;
    const effectiveTier: PlanTier = isTrialActive ? 'PRO_TRIAL' : 'FREE';

    return this.buildQuotasForTier(
      workspaceId,
      effectiveTier,
      isTrialActive,
      trialDaysRemaining,
      new Date(trialEndsAtMs).toISOString(),
    );
  }

  private buildQuotasForTier(
    workspaceId: string,
    tier: PlanTier,
    isTrialActive: boolean,
    trialDaysRemaining: number,
    trialEndsAt: string | null,
  ): WorkspacePlanStatusEntity {
    if (tier === 'FOUNDER_UNLIMITED' || tier === 'TEAM' || tier === 'PRO' || tier === 'PRO_TRIAL') {
      return {
        workspaceId,
        tier,
        isTrialActive,
        trialDaysRemaining,
        trialEndsAt,
        isFounderUnlimited: tier === 'FOUNDER_UNLIMITED',
        maxProjects: UNLIMITED_QUOTA,
        maxDocuments: UNLIMITED_QUOTA,
        maxCanvasElements: UNLIMITED_QUOTA,
        mcpWriteEnabled: true,
      };
    }

    return {
      workspaceId,
      tier: 'FREE',
      isTrialActive: false,
      trialDaysRemaining: 0,
      trialEndsAt,
      isFounderUnlimited: false,
      maxProjects: 1,
      maxDocuments: 15,
      maxCanvasElements: 75,
      mcpWriteEnabled: false,
    };
  }
}
