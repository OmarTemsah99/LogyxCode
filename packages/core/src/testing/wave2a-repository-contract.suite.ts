import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import type { CoreRepositories, UnitOfWork } from '../ports/persistence.port.js';

export interface Wave2aRepositoryContractFixture {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  seedOrganizationsAndMembers(seed: {
    userId: string;
    otherUserId: string;
    orgAId: string;
    orgBId: string;
    orgACreatedAt: Date;
    orgBCreatedAt: Date;
    memberACreatedAt: Date;
    memberBCreatedAt: Date;
    otherMemberCreatedAt: Date;
  }): Promise<void>;
  dispose(): Promise<void>;
}

export function defineWave2aRepositoryContractTests(
  suiteName: string,
  createFixture: () => Promise<Wave2aRepositoryContractFixture>,
): void {
  describe(`${suiteName} – Wave 2A Repository Contract`, () => {
    let fixture: Wave2aRepositoryContractFixture;
    const userId = 'u_w2a_1';
    const otherUserId = 'u_w2a_2';
    const orgAId = 'org_w2a_a';
    const orgBId = 'org_w2a_b';

    beforeEach(async () => {
      fixture = await createFixture();
    });

    afterEach(async () => {
      await fixture.dispose();
    });

    it('handles users CRUD, filters, ordering, image update, and missing delete', async () => {
      const u1 = await fixture.repos.users.create({
        id: 'usr_c1',
        name: 'Alice',
        email: 'alice@logyx.dev',
        emailVerified: true,
        settings: '{"theme":"dark"}',
      });
      const u2 = await fixture.repos.users.create({
        id: 'usr_c2',
        name: 'Bob',
        email: 'bob@logyx.dev',
      });

      expect((await fixture.repos.users.findById(u1.id))?.email).toBe('alice@logyx.dev');
      expect((await fixture.repos.users.findByEmail('bob@logyx.dev'))?.id).toBe(u2.id);

      expect(await fixture.repos.users.list({ email: 'alice@logyx.dev' })).toHaveLength(1);
      expect(await fixture.repos.users.list({ id: u2.id })).toHaveLength(1);
      expect(await fixture.repos.users.list({ name: 'Alice' })).toHaveLength(1);

      const asc = await fixture.repos.users.list({ orderByCreatedAt: 'asc', skip: 0, take: 2 });
      const desc = await fixture.repos.users.list({ orderByCreatedAt: 'desc', skip: 0, take: 2 });
      expect(asc).toHaveLength(2);
      expect(desc).toHaveLength(2);
      expect(asc[0]?.createdAt.getTime()).toBeLessThanOrEqual(
        asc[1]?.createdAt.getTime() ?? 0,
      );
      expect(desc[0]?.createdAt.getTime()).toBeGreaterThanOrEqual(
        desc[1]?.createdAt.getTime() ?? 0,
      );

      const updated = await fixture.repos.users.update(u1.id, {
        name: 'Alice Updated',
        settings: '{"theme":"light"}',
      });
      expect(updated.name).toBe('Alice Updated');
      expect(updated.settings).toBe('{"theme":"light"}');

      await fixture.repos.users.updateImage(u1.id, 'https://cdn.test/avatar.png');
      expect((await fixture.repos.users.findById(u1.id))?.image).toBe(
        'https://cdn.test/avatar.png',
      );

      const deleted = await fixture.repos.users.delete(u2.id);
      expect(deleted?.id).toBe(u2.id);
      expect(await fixture.repos.users.delete('missing_user')).toBeNull();
    });

    it('handles apiKeys lifecycle, descending order, ownership filter, and user projection', async () => {
      await fixture.repos.users.create({
        id: userId,
        name: 'Key Owner',
        email: 'owner@logyx.dev',
        emailVerified: true,
      });

      const k1 = await fixture.repos.apiKeys.create({
        name: 'First',
        keyHash: 'hash_1',
        prefix: 'lyx_live_1111111',
        userId,
      });
      const k2 = await fixture.repos.apiKeys.create({
        name: 'Second',
        keyHash: 'hash_2',
        prefix: 'lyx_live_ro_2222',
        userId,
        expiresAt: new Date('2030-01-01T00:00:00.000Z'),
      });

      const listed = await fixture.repos.apiKeys.listByUser(userId);
      expect(listed).toHaveLength(2);
      expect(listed[0]?.createdAt.getTime()).toBeGreaterThanOrEqual(
        listed[1]?.createdAt.getTime() ?? 0,
      );

      expect((await fixture.repos.apiKeys.findByIdAndUser(k1.id, userId))?.id).toBe(k1.id);
      expect(await fixture.repos.apiKeys.findByIdAndUser(k1.id, otherUserId)).toBeNull();

      const withUser = await fixture.repos.apiKeys.findByKeyHashWithUser('hash_2');
      expect(withUser?.id).toBe(k2.id);
      expect(withUser?.user?.emailVerified).toBe(true);
      expect(withUser?.user?.email).toBe('owner@logyx.dev');

      await fixture.repos.apiKeys.deleteById(k1.id);
      expect(await fixture.repos.apiKeys.findByIdAndUser(k1.id, userId)).toBeNull();
    });

    it('handles organizations and memberships ordering, metadata update, and delete', async () => {
      await fixture.seedOrganizationsAndMembers({
        userId,
        otherUserId,
        orgAId,
        orgBId,
        orgACreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        orgBCreatedAt: new Date('2026-01-02T00:00:00.000Z'),
        memberACreatedAt: new Date('2026-01-03T00:00:00.000Z'),
        memberBCreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        otherMemberCreatedAt: new Date('2026-01-04T00:00:00.000Z'),
      });

      expect((await fixture.repos.organizations.findById(orgAId))?.id).toBe(orgAId);

      const userOrgs = await fixture.repos.organizations.listByUserId(userId);
      expect(userOrgs.map((o) => o.id)).toEqual([orgBId, orgAId]);

      const updated = await fixture.repos.organizations.updateMetadata(
        orgAId,
        '{"plan":{"tier":"PRO"}}',
      );
      expect(updated.metadata).toBe('{"plan":{"tier":"PRO"}}');

      const members = await fixture.repos.memberships.listMembers(orgAId);
      expect(members.map((m) => m.userId)).toEqual([userId, otherUserId]);
      expect(members[0]?.user?.id).toBe(userId);

      const single = await fixture.repos.memberships.findMember(orgAId, userId);
      expect(single?.role).toBe('owner');

      expect((await fixture.repos.organizations.delete(orgBId))?.id).toBe(orgBId);
      expect(await fixture.repos.organizations.delete('missing_org')).toBeNull();
    });

    it('handles projects lifecycle, active counts, deleted list, restore, and purge', async () => {
      await fixture.seedOrganizationsAndMembers({
        userId,
        otherUserId,
        orgAId,
        orgBId,
        orgACreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        orgBCreatedAt: new Date('2026-01-02T00:00:00.000Z'),
        memberACreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        memberBCreatedAt: new Date('2026-01-02T00:00:00.000Z'),
        otherMemberCreatedAt: new Date('2026-01-03T00:00:00.000Z'),
      });

      const p1 = await fixture.repos.projects.create({
        name: 'Alpha',
        authorId: userId,
        organizationId: orgAId,
        position: 1,
      });
      const p2 = await fixture.repos.projects.create({
        name: 'Beta',
        authorId: userId,
        organizationId: orgAId,
      });

      expect(await fixture.repos.projects.countActiveByWorkspace(orgAId)).toBe(2);
      expect(await fixture.repos.projects.list({ organizationId: orgAId })).toHaveLength(2);

      const updated = await fixture.repos.projects.update(p1.id, {
        name: 'Alpha Renamed',
        position: 5,
      });
      expect(updated.name).toBe('Alpha Renamed');
      expect(updated.position).toBe(5);

      await fixture.repos.documents.create({
        name: 'Active Doc',
        authorId: userId,
        projectId: p1.id,
      });
      expect(await fixture.repos.projects.countActiveDocuments(p1.id)).toBe(1);

      const oldDeletedAt = new Date('2026-01-01T00:00:00.000Z');
      const recentDeletedAt = new Date('2026-01-10T00:00:00.000Z');
      await fixture.repos.projects.softDelete(p1.id, oldDeletedAt);
      await fixture.repos.projects.softDelete(p2.id, recentDeletedAt);

      expect(await fixture.repos.projects.list({ organizationId: orgAId })).toHaveLength(0);
      expect(await fixture.repos.projects.countActiveByWorkspace(orgAId)).toBe(0);
      expect(await fixture.repos.projects.findById(p1.id)).not.toBeNull();
      expect(
        await fixture.repos.projects.findById(p1.id, { includeDeleted: false }),
      ).toBeNull();

      const deletedRecent = await fixture.repos.projects.listDeletedByWorkspace(
        orgAId,
        new Date('2026-01-05T00:00:00.000Z'),
      );
      expect(deletedRecent.map((p) => p.id)).toEqual([p2.id]);
      expect(deletedRecent[0]?.author?.id).toBe(userId);

      const restored = await fixture.repos.projects.restore(p2.id);
      expect(restored.deletedAt).toBeNull();

      const purged = await fixture.repos.projects.purgeExpired(
        new Date('2026-01-05T00:00:00.000Z'),
      );
      expect(purged).toBe(1);
      expect(await fixture.repos.projects.findById(p1.id)).toBeNull();
    });

    it('handles folders nesting, parent chain, project relation, soft delete, restore, and purge', async () => {
      await fixture.seedOrganizationsAndMembers({
        userId,
        otherUserId,
        orgAId,
        orgBId,
        orgACreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        orgBCreatedAt: new Date('2026-01-02T00:00:00.000Z'),
        memberACreatedAt: new Date('2026-01-01T00:00:00.000Z'),
        memberBCreatedAt: new Date('2026-01-02T00:00:00.000Z'),
        otherMemberCreatedAt: new Date('2026-01-03T00:00:00.000Z'),
      });

      const projA = await fixture.repos.projects.create({
        name: 'Proj A',
        authorId: userId,
        organizationId: orgAId,
      });
      const projB = await fixture.repos.projects.create({
        name: 'Proj B',
        authorId: userId,
        organizationId: orgBId,
      });

      const root = await fixture.repos.folders.create({
        name: 'Root',
        authorId: userId,
        projectId: projA.id,
      });
      const child = await fixture.repos.folders.create({
        name: 'Child',
        authorId: userId,
        projectId: projA.id,
        parentId: root.id,
      });
      const grandchild = await fixture.repos.folders.create({
        name: 'Grandchild',
        authorId: userId,
        projectId: projA.id,
        parentId: child.id,
      });
      const otherOrgFolder = await fixture.repos.folders.create({
        name: 'Other Org Folder',
        authorId: userId,
        projectId: projB.id,
      });

      expect(await fixture.repos.folders.list({ projectId: projA.id })).toHaveLength(3);
      const found = await fixture.repos.folders.findById(child.id);
      expect(found?.project?.organizationId).toBe(orgAId);

      expect(await fixture.repos.folders.findParentId(grandchild.id)).toBe(child.id);
      expect(await fixture.repos.folders.findParentId(child.id)).toBe(root.id);
      expect(await fixture.repos.folders.findParentId(root.id)).toBeNull();

      const renamed = await fixture.repos.folders.update(child.id, {
        name: 'Child Renamed',
      });
      expect(renamed.name).toBe('Child Renamed');

      await fixture.repos.folders.softDelete(
        grandchild.id,
        new Date('2026-01-01T00:00:00.000Z'),
      );
      await fixture.repos.folders.softDelete(
        child.id,
        new Date('2026-01-10T00:00:00.000Z'),
      );
      await fixture.repos.folders.softDelete(
        otherOrgFolder.id,
        new Date('2026-01-10T00:00:00.000Z'),
      );

      expect(await fixture.repos.folders.list({ projectId: projA.id })).toHaveLength(1);
      expect(
        await fixture.repos.folders.findById(child.id, { includeDeleted: false }),
      ).toBeNull();

      const deletedInOrgA = await fixture.repos.folders.listDeletedByWorkspace(
        orgAId,
        new Date('2026-01-05T00:00:00.000Z'),
      );
      expect(deletedInOrgA.map((f) => f.id)).toEqual([child.id]);
      expect(deletedInOrgA[0]?.author?.id).toBe(userId);

      await fixture.repos.folders.restore(child.id);
      expect(
        await fixture.repos.folders.findById(child.id, { includeDeleted: false }),
      ).not.toBeNull();

      const purged = await fixture.repos.folders.purgeExpired(
        new Date('2026-01-05T00:00:00.000Z'),
      );
      expect(purged).toBe(1);
      expect(await fixture.repos.folders.findById(grandchild.id)).toBeNull();
    });
  });
}
