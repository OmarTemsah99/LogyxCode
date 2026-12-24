import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { WorkspacePlanService } from './workspace-plan.service.js';

describe('WorkspacePlanService (14-Day Pro Trial & HMAC-Signed Founder Entitlement)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  const createMockOrgPrisma = (initialOrg: {
    id: string;
    createdAt: string;
    metadata: string | null;
  }) => {
    let current = { ...initialOrg };
    return {
      getCurrent: () => current,
      orm: {
        public: {
          Organization: {
            first: jest.fn(async ({ id }: { id: string }) =>
              id === current.id ? current : null,
            ),
            where: jest.fn(({ id }: { id: string }) => ({
              updateFirst: jest.fn(async (patch: { metadata: string }) => {
                if (id === current.id) {
                  current = { ...current, metadata: patch.metadata };
                }
                return current;
              }),
            })),
          },
        },
      },
    };
  };

  it('should grant 14-day PRO_TRIAL to newly created workspaces and downgrade to FREE after 14 days', async () => {
    const recentPrisma = createMockOrgPrisma({
      id: 'org_new',
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      metadata: '{}',
    });
    const recentService = new WorkspacePlanService(recentPrisma as never);
    const activeStatus = await recentService.getWorkspacePlanStatus('org_new');
    expect(activeStatus.tier).toBe('PRO_TRIAL');
    expect(activeStatus.isTrialActive).toBe(true);
    expect(activeStatus.trialDaysRemaining).toBe(12);
    expect(activeStatus.mcpWriteEnabled).toBe(true);

    const expiredPrisma = createMockOrgPrisma({
      id: 'org_old',
      createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
      metadata: '{}',
    });
    const expiredService = new WorkspacePlanService(expiredPrisma as never);
    const expiredStatus = await expiredService.getWorkspacePlanStatus('org_old');
    expect(expiredStatus.tier).toBe('FREE');
    expect(expiredStatus.isTrialActive).toBe(false);
    expect(expiredStatus.trialDaysRemaining).toBe(0);
    expect(expiredStatus.maxDocuments).toBe(15);
  });

  it('should reject forged/unsigned FOUNDER_UNLIMITED or PRO tiers in metadata (anti-tamper protection)', async () => {
    const forgedMetadata = JSON.stringify({
      plan: {
        tier: 'FOUNDER_UNLIMITED',
        expiresAt: 'never',
        signature: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
      },
    });
    const mockPrisma = createMockOrgPrisma({
      id: 'org_tampered',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      metadata: forgedMetadata,
    });
    const service = new WorkspacePlanService(mockPrisma as never);
    const status = await service.getWorkspacePlanStatus('org_tampered', {
      id: 'attacker_id',
      email: 'hacker@example.com',
      emailVerified: true,
    });

    expect(status.tier).toBe('FREE');
    expect(status.isFounderUnlimited).toBe(false);
  });

  it('should mint HMAC-SHA256 signed FOUNDER_UNLIMITED entitlement only for verified founder session', async () => {
    const env = process.env as Record<string, string | undefined>;
    env.FOUNDER_USER_EMAILS = 'founder@logyxcode.com';
    const mockPrisma = createMockOrgPrisma({
      id: 'org_founder',
      createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
      metadata: '{}',
    });
    const service = new WorkspacePlanService(mockPrisma as never);

    // Unverified email with same address must NOT get founder entitlement
    const unverifiedStatus = await service.getWorkspacePlanStatus('org_founder', {
      id: 'u_spoof',
      email: 'founder@logyxcode.com',
      emailVerified: false,
    });
    expect(unverifiedStatus.tier).toBe('FREE');

    // Verified founder session mints cryptographic HMAC-signed FOUNDER_UNLIMITED entitlement
    const verifiedStatus = await service.getWorkspacePlanStatus('org_founder', {
      id: 'u_founder',
      email: 'founder@logyxcode.com',
      emailVerified: true,
    });
    expect(verifiedStatus.tier).toBe('FOUNDER_UNLIMITED');
    expect(verifiedStatus.isFounderUnlimited).toBe(true);
    expect(verifiedStatus.mcpWriteEnabled).toBe(true);
  });
});
