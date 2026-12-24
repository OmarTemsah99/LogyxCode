import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { LogyxKernel, createOrganizationsPlugin } from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { WorkspacePlanService } from './workspace-plan.service.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function parseCsv(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

describe('WorkspacePlanService (14-Day Pro Trial & HMAC-Signed Founder Entitlement)', () => {
  const originalEnv = process.env;
  let state: InMemoryDbState;
  let service: WorkspacePlanService;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    const setup = createInMemoryAdapters(NOW);
    state = setup.state;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(
      createOrganizationsPlugin({
        getMasterSecret: () =>
          process.env.ENCRYPTION_MASTER_KEY?.trim() ||
          process.env.BETTER_AUTH_SECRET?.trim(),
        getFounderConfig: () => ({
          userIds: parseCsv(process.env.FOUNDER_USER_IDS),
          userEmails: parseCsv(process.env.FOUNDER_USER_EMAILS),
        }),
      }),
    );
    await kernel.boot();

    service = new WorkspacePlanService(kernel);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should grant 14-day PRO_TRIAL to newly created workspaces and downgrade to FREE after 14 days', async () => {
    state.organizations.set('org_new', {
      id: 'org_new',
      name: 'New Org',
      slug: 'new-org',
      logo: null,
      createdAt: new Date(NOW.getTime() - 2 * DAY_MS),
      metadata: '{}',
    });
    const activeStatus = await service.getWorkspacePlanStatus('org_new');
    expect(activeStatus.tier).toBe('PRO_TRIAL');
    expect(activeStatus.isTrialActive).toBe(true);
    expect(activeStatus.trialDaysRemaining).toBe(12);
    expect(activeStatus.mcpWriteEnabled).toBe(true);

    state.organizations.set('org_old', {
      id: 'org_old',
      name: 'Old Org',
      slug: 'old-org',
      logo: null,
      createdAt: new Date(NOW.getTime() - 20 * DAY_MS),
      metadata: '{}',
    });
    const expiredStatus = await service.getWorkspacePlanStatus('org_old');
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
        signature:
          'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
      },
    });
    state.organizations.set('org_tampered', {
      id: 'org_tampered',
      name: 'Tampered Org',
      slug: 'tampered-org',
      logo: null,
      createdAt: new Date(NOW.getTime() - 30 * DAY_MS),
      metadata: forgedMetadata,
    });
    const status = await service.getWorkspacePlanStatus('org_tampered', {
      id: 'attacker_id',
      email: 'hacker@example.com',
      emailVerified: true,
    });

    expect(status.tier).toBe('FREE');
    expect(status.isFounderUnlimited).toBe(false);
  });

  it('should mint HMAC-SHA256 signed FOUNDER_UNLIMITED entitlement only for verified founder session', async () => {
    process.env.FOUNDER_USER_EMAILS = 'founder@logyxcode.com';
    state.organizations.set('org_founder', {
      id: 'org_founder',
      name: 'Founder Org',
      slug: 'founder-org',
      logo: null,
      createdAt: new Date(NOW.getTime() - 60 * DAY_MS),
      metadata: '{}',
    });

    const unverifiedStatus = await service.getWorkspacePlanStatus(
      'org_founder',
      {
        id: 'u_spoof',
        email: 'founder@logyxcode.com',
        emailVerified: false,
      },
    );
    expect(unverifiedStatus.tier).toBe('FREE');

    const verifiedStatus = await service.getWorkspacePlanStatus('org_founder', {
      id: 'u_founder',
      email: 'founder@logyxcode.com',
      emailVerified: true,
    });
    expect(verifiedStatus.tier).toBe('FOUNDER_UNLIMITED');
    expect(verifiedStatus.isFounderUnlimited).toBe(true);
    expect(verifiedStatus.mcpWriteEnabled).toBe(true);
  });

  it('should issue signed paid plan entitlements and clear plan status cache', async () => {
    state.organizations.set('org_pro', {
      id: 'org_pro',
      name: 'Pro Org',
      slug: 'pro-org',
      logo: null,
      createdAt: new Date(NOW.getTime() - 60 * DAY_MS),
      metadata: '{}',
    });

    const before = await service.getWorkspacePlanStatus('org_pro');
    expect(before.tier).toBe('FREE');

    const issued = await service.issueSignedPlanEntitlement(
      'org_pro',
      'PRO',
      'never',
      'sub_123',
    );
    expect(issued.tier).toBe('PRO');
    expect(issued.externalSubscriptionId).toBe('sub_123');
    expect(issued.signature).toMatch(/^[0-9a-f]{64}$/);

    await service.clearPlanStatusCache('org_pro');
    const after = await service.getWorkspacePlanStatus('org_pro');
    expect(after.tier).toBe('PRO');
    expect(after.mcpWriteEnabled).toBe(true);
  });
});
