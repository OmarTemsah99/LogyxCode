import type {
  PlanTier,
  StoredPlanMetadata,
  WorkspacePlanStatus,
} from '../../domain/entities.js';
import type { HmacSignerPort } from '../../ports/crypto.port.js';
import { buildEntitlementPayload } from './plan-signer.js';

export const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
export const UNLIMITED_QUOTA = 999_999;
export const DEFAULT_PLAN_CACHE_TTL_MS = 60_000;

export interface FounderConfig {
  readonly userIds: readonly string[];
  readonly userEmails: readonly string[];
}

export interface PlanIdentity {
  readonly id?: string | null;
  readonly email?: string | null;
  readonly emailVerified?: boolean | null;
}

export function isVerifiedFounderIdentity(
  user: PlanIdentity | undefined,
  config: FounderConfig,
): boolean {
  if (!user) {
    return false;
  }
  const normalizedIds = config.userIds.map((id) => id.trim()).filter(Boolean);
  if (user.id && normalizedIds.includes(user.id)) {
    return true;
  }
  if (user.emailVerified !== true || !user.email) {
    return false;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  const normalizedEmails = config.userEmails
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return normalizedEmails.includes(normalizedEmail);
}

export function parseOrganizationMetadata(
  raw: string | null | undefined,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function isPaidTier(tier: PlanTier | undefined): tier is 'PRO' | 'TEAM' | 'FOUNDER_UNLIMITED' {
  return tier === 'PRO' || tier === 'TEAM' || tier === 'FOUNDER_UNLIMITED';
}

export async function verifySignedPlan(
  signer: HmacSignerPort,
  workspaceId: string,
  plan: StoredPlanMetadata | undefined,
  nowMs: number,
): Promise<PlanTier | null> {
  if (!plan?.signature || !isPaidTier(plan.tier)) {
    return null;
  }
  const expiresAt = plan.expiresAt ?? 'never';
  const payload = buildEntitlementPayload(workspaceId, plan.tier, expiresAt);
  const valid = await signer.verify(payload, plan.signature);
  if (!valid) {
    return null;
  }
  if (expiresAt !== 'never') {
    const expMs = new Date(expiresAt).getTime();
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return null;
    }
  }
  return plan.tier;
}

export function buildQuotasForTier(
  workspaceId: string,
  tier: PlanTier,
  isTrialActive: boolean,
  trialDaysRemaining: number,
  trialEndsAt: string | null,
): WorkspacePlanStatus {
  if (tier !== 'FREE') {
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

export function computeTrialOrFreeStatus(
  workspaceId: string,
  createdAt: Date,
  nowMs: number,
): WorkspacePlanStatus {
  const trialEndsAtMs = createdAt.getTime() + TRIAL_DURATION_MS;
  const remainingMs = trialEndsAtMs - nowMs;
  const isTrialActive = remainingMs > 0;
  const trialDaysRemaining = isTrialActive
    ? Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))
    : 0;
  const effectiveTier: PlanTier = isTrialActive ? 'PRO_TRIAL' : 'FREE';
  return buildQuotasForTier(
    workspaceId,
    effectiveTier,
    isTrialActive,
    trialDaysRemaining,
    new Date(trialEndsAtMs).toISOString(),
  );
}
