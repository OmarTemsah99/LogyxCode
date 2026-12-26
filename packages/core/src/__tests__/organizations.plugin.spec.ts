import { beforeEach, describe, expect, it } from '@jest/globals';
import {
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  buildEntitlementPayload,
  createOrganizationsPlugin,
  createWebCryptoHmacSigner,
  isVerifiedFounderIdentity,
  type ActorContext,
  type MemberWithUser,
  type OrganizationEntity,
  type StoredPlanMetadata,
  type WorkspacePlanStatus,
} from '../index.js';
import {
  UNLIMITED_QUOTA,
  buildQuotasForTier,
  verifySignedPlan,
} from '../plugins/organizations/workspace-plan.logic.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const BASE_TIME = new Date('2026-01-01T00:00:00.000Z');
const ownerActor: ActorContext = {
  userId: 'u_owner',
  email: 'owner@logyx.dev',
  emailVerified: true,
  mode: 'cloud',
};
const memberActor: ActorContext = {
  userId: 'u_member',
  email: 'member@logyx.dev',
  emailVerified: true,
  mode: 'cloud',
};
const founderActor: ActorContext = {
  userId: 'u_founder',
  email: 'founder@logyx.dev',
  emailVerified: true,
  mode: 'cloud',
};
const outsiderActor: ActorContext = {
  userId: 'u_outsider',
  mode: 'cloud',
};

describe('OrganizationsPlugin', () => {
  let kernel: LogyxKernel;
  let env: ReturnType<typeof createInMemoryAdapters>;
  const masterSecret = 'super-secret-master-passphrase';

  beforeEach(async () => {
    env = createInMemoryAdapters(BASE_TIME);
    env.state.users.set('u_owner', {
      id: 'u_owner',
      name: 'Owner',
      email: 'owner@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.users.set('u_member', {
      id: 'u_member',
      name: 'Member',
      email: 'member@logyx.dev',
      emailVerified: true,
      image: null,
      settings: null,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    });
    env.state.organizations.set('org_1', {
      id: 'org_1',
      name: 'Acme',
      slug: 'acme',
      logo: null,
      metadata: JSON.stringify({ customFlag: true }),
      createdAt: BASE_TIME,
    });
    env.state.members.set('org_1:u_owner', {
      id: 'm_1',
      organizationId: 'org_1',
      userId: 'u_owner',
      role: 'owner',
      email: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    env.state.members.set('org_1:u_member', {
      id: 'm_2',
      organizationId: 'org_1',
      userId: 'u_member',
      role: 'member',
      email: 'explicit@logyx.dev',
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    kernel = new LogyxKernel(env.adapters);
    kernel.registerPlugin(
      createOrganizationsPlugin({
        getMasterSecret: () => masterSecret,
        getFounderConfig: () => ({
          userIds: ['u_founder_id'],
          userEmails: ['Founder@Logyx.dev'],
        }),
      }),
    );
    await kernel.boot();
  });

  it('lists organizations, verifies membership on getById, falls back member email without mutating, and enforces owner delete', async () => {
    const mine = await kernel.executeQuery<OrganizationEntity[]>(
      'organizations.listMine',
      {},
      ownerActor,
    );
    expect(mine.map((o) => o.id)).toEqual(['org_1']);

    await expect(
      kernel.executeQuery('organizations.getById', { id: 'org_1' }, outsiderActor),
    ).rejects.toThrow('Unauthorized: You are not a member of this workspace');

    expect(
      (await kernel.executeQuery<OrganizationEntity | null>('organizations.getById', { id: 'org_1' }, ownerActor))?.slug,
    ).toBe('acme');

    const members = await kernel.executeQuery<MemberWithUser[]>(
      'organizations.listMembers',
      { organizationId: 'org_1' },
      ownerActor,
    );
    expect(members[0]?.email).toBe('owner@logyx.dev');
    expect(members[1]?.email).toBe('explicit@logyx.dev');
    // No write-on-read side effect
    expect(env.state.members.get('org_1:u_owner')?.email).toBeNull();

    const membership = await kernel.executeQuery<MemberWithUser | null>(
      'organizations.getMembership',
      { organizationId: 'org_1' },
      memberActor,
    );
    expect(membership?.role).toBe('member');

    await expect(
      kernel.executeCommand('organizations.delete', { id: 'org_1' }, memberActor),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      kernel.executeCommand('organizations.delete', { id: 'org_1' }, outsiderActor),
    ).rejects.toThrow(UnauthorizedError);

    const deleted = await kernel.executeCommand<OrganizationEntity>(
      'organizations.delete',
      { id: 'org_1' },
      ownerActor,
    );
    expect(deleted.id).toBe('org_1');
    expect(env.state.organizations.has('org_1')).toBe(false);
  });

  it('handles 14-day trial, free fallback, signed plans, founder auto-mint, anti-tamper, and cache TTL', async () => {
    const trial = await kernel.executeQuery<WorkspacePlanStatus>(
      'organizations.getPlanStatus',
      { workspaceId: 'org_1' },
      ownerActor,
    );
    expect(trial.tier).toBe('PRO_TRIAL');
    expect(trial.isTrialActive).toBe(true);
    expect(trial.trialDaysRemaining).toBe(14);
    expect(trial.mcpWriteEnabled).toBe(true);

    // Advance 15 days -> past cache TTL and past trial
    env.advanceTime(15 * 24 * 60 * 60 * 1000);
    const free = await kernel.executeQuery<WorkspacePlanStatus>(
      'organizations.getPlanStatus',
      { workspaceId: 'org_1' },
      ownerActor,
    );
    expect(free.tier).toBe('FREE');
    expect(free.maxProjects).toBe(1);
    expect(free.maxDocuments).toBe(15);
    expect(free.maxCanvasElements).toBe(75);
    expect(free.mcpWriteEnabled).toBe(false);

    // Tampered signature rejected
    env.state.organizations.set('org_1', {
      ...env.state.organizations.get('org_1')!,
      metadata: JSON.stringify({
        customFlag: true,
        plan: { tier: 'FOUNDER_UNLIMITED', expiresAt: 'never', signature: '0'.repeat(64) },
      }),
    });
    await kernel.executeCommand('organizations.clearPlanStatusCache', { workspaceId: 'org_1' }, ownerActor);
    const afterTamper = await kernel.executeQuery<WorkspacePlanStatus>(
      'organizations.getPlanStatus',
      { workspaceId: 'org_1' },
      ownerActor,
    );
    expect(afterTamper.tier).toBe('FREE');

    // Issue signed PRO plan preserving existing metadata keys and invalidating cache
    const issued = await kernel.executeCommand<StoredPlanMetadata>(
      'organizations.issueSignedPlan',
      { workspaceId: 'org_1', tier: 'PRO', expiresAt: '2026-02-01T00:00:00.000Z', externalSubscriptionId: 'sub_123' },
      ownerActor,
    );
    expect(issued.signature).toMatch(/^[0-9a-f]{64}$/);
    const rawMeta = JSON.parse(env.state.organizations.get('org_1')?.metadata ?? '{}') as Record<string, unknown>;
    expect(rawMeta.customFlag).toBe(true);

    const proStatus = await kernel.executeQuery<WorkspacePlanStatus>(
      'organizations.getPlanStatus',
      { workspaceId: 'org_1' },
      ownerActor,
    );
    expect(proStatus.tier).toBe('PRO');
    expect(proStatus.maxProjects).toBe(999_999);

    // Founder auto-mint only when emailVerified is true (or ID matches)
    expect(
      isVerifiedFounderIdentity(
        { id: 'u_x', email: 'founder@logyx.dev', emailVerified: false },
        { userIds: ['u_founder_id'], userEmails: ['founder@logyx.dev'] },
      ),
    ).toBe(false);
    const founderStatus = await kernel.executeQuery<WorkspacePlanStatus>(
      'organizations.getPlanStatus',
      { workspaceId: 'org_1' },
      founderActor,
    );
    expect(founderStatus.tier).toBe('FOUNDER_UNLIMITED');
    expect(founderStatus.isFounderUnlimited).toBe(true);

    // Missing org throws NotFoundError
    await expect(
      kernel.executeCommand('organizations.issueSignedPlan', { workspaceId: 'missing', tier: 'PRO' }, ownerActor),
    ).rejects.toThrow(NotFoundError);
  });

  it('derives deterministic HMAC signatures for hex, passphrase, and fallback secrets and rejects invalid tags', async () => {
    const payload = buildEntitlementPayload('ws_1', 'PRO', 'never');
    const hexSecret = 'ab'.repeat(32);
    const hexSigner = createWebCryptoHmacSigner(() => hexSecret);
    const sigHex = await hexSigner.sign(payload);
    expect(sigHex).toMatch(/^[0-9a-f]{64}$/);
    expect(await hexSigner.verify(payload, sigHex)).toBe(true);
    expect(await hexSigner.verify(payload, 'short')).toBe(false);
    expect(await hexSigner.verify(payload, 'z'.repeat(64))).toBe(false);
    expect(await hexSigner.verify(`${payload}!`, sigHex)).toBe(false);

    const fallbackSignerA = createWebCryptoHmacSigner(() => '   ');
    const fallbackSignerB = createWebCryptoHmacSigner();
    expect(await fallbackSignerA.sign(payload)).toBe(await fallbackSignerB.sign(payload));
  });

  it('supports LOCAL_UNLIMITED in PlanTier quotas while rejecting signed cloud LOCAL_UNLIMITED plans', async () => {
    const status = buildQuotasForTier('org_1', 'LOCAL_UNLIMITED', false, 0, null);
    expect(status.tier).toBe('LOCAL_UNLIMITED');
    expect(status.maxProjects).toBe(UNLIMITED_QUOTA);
    expect(status.maxDocuments).toBe(UNLIMITED_QUOTA);
    expect(status.maxCanvasElements).toBe(UNLIMITED_QUOTA);
    expect(status.mcpWriteEnabled).toBe(true);
    expect(status.isFounderUnlimited).toBe(false);

    const signer = createWebCryptoHmacSigner(() => masterSecret);
    const sig = await signer.sign(buildEntitlementPayload('org_1', 'LOCAL_UNLIMITED', 'never'));
    const verified = await verifySignedPlan(
      signer,
      'org_1',
      { tier: 'LOCAL_UNLIMITED', expiresAt: 'never', signature: sig },
      BASE_TIME.getTime(),
    );
    expect(verified).toBeNull();
  });
});
