import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createRepositoryPluginStorage } from '../ports/plugin-record.repository.js';
import type { OutboxPort } from '../ports/outbox.port.js';
import type { PluginRecordRepository } from '../ports/plugin-record.repository.js';
import type { ClockPort } from '../ports/runtime.port.js';
import type { SyncRepository } from '../ports/sync.repository.js';

export interface Phase3SyncContractFixture {
  readonly sync: SyncRepository;
  readonly pluginRecords: PluginRecordRepository;
  readonly outbox?: OutboxPort;
  readonly clock?: ClockPort;
  seedWorkspace?(workspaceId: string, userId: string): Promise<void>;
  advanceTime?(ms: number): void;
  dispose(): Promise<void>;
}

export function definePhase3SyncContractTests(
  suiteName: string,
  createFixture: () => Promise<Phase3SyncContractFixture>,
): void {
  describe(`${suiteName} – Phase 3 Sync Contract`, () => {
    let fixture: Phase3SyncContractFixture;
    const wsA = 'ws_p3_a';
    const wsB = 'ws_p3_b';
    const userA = 'u_p3_a';
    const userB = 'u_p3_b';

    beforeEach(async () => {
      fixture = await createFixture();
      await fixture.seedWorkspace?.(wsA, userA);
      await fixture.seedWorkspace?.(wsB, userB);
    });

    afterEach(async () => {
      await fixture.dispose();
    });

    it('handles SyncRepository monotonic seq, idempotency lookup, latest entity lookup, pagination, and workspace isolation', async () => {
      expect(await fixture.sync.getLatestSeq(wsA)).toBe(0);

      const c1 = await fixture.sync.appendChange({
        workspaceId: wsA,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'Doc v1' },
        mutationId: 'mut_1',
        deviceId: 'dev_1',
        actorId: userA,
        serverVersion: 1,
      });
      fixture.advanceTime?.(1000);
      const c2 = await fixture.sync.appendChange({
        workspaceId: wsA,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'Doc v2' },
        mutationId: 'mut_2',
        deviceId: 'dev_2',
        actorId: userA,
        baseVersion: 1,
        serverVersion: 2,
      });
      const c3 = await fixture.sync.appendChange({
        workspaceId: wsA,
        entityType: 'folder',
        entityId: 'fold_1',
        operation: 'upsert',
        payload: { name: 'Folder 1' },
        mutationId: 'mut_3',
        deviceId: 'dev_1',
        actorId: userA,
        serverVersion: 1,
      });
      const b1 = await fixture.sync.appendChange({
        workspaceId: wsB,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'Workspace B doc' },
        mutationId: 'mut_1',
        deviceId: 'dev_b',
        actorId: userB,
        serverVersion: 1,
      });

      expect(c1.seq).toBe(1);
      expect(c2.seq).toBe(2);
      expect(c3.seq).toBe(3);
      expect(b1.seq).toBe(1);
      expect(await fixture.sync.getLatestSeq(wsA)).toBe(3);
      expect(await fixture.sync.getLatestSeq(wsB)).toBe(1);

      const dup = await fixture.sync.findChangeByMutationId(wsA, 'mut_1');
      expect(dup?.id).toBe(c1.id);
      expect(await fixture.sync.findChangeByMutationId(wsA, 'missing')).toBeNull();

      const latestDocA = await fixture.sync.findLatestChangeForEntity(
        wsA,
        'document',
        'doc_1',
      );
      expect(latestDocA?.seq).toBe(2);
      expect(latestDocA?.serverVersion).toBe(2);
      expect(latestDocA?.payload).toEqual({ name: 'Doc v2' });

      const page1 = await fixture.sync.listChangesSince(wsA, 0, 2);
      expect(page1.map((c) => c.seq)).toEqual([1, 2]);
      const page2 = await fixture.sync.listChangesSince(wsA, 2, 2);
      expect(page2.map((c) => c.seq)).toEqual([3]);
      const wsBList = await fixture.sync.listChangesSince(wsB, 0);
      expect(wsBList).toHaveLength(1);
      expect(wsBList[0]?.payload).toEqual({ name: 'Workspace B doc' });
    });

    it('handles SyncRepository cursors get, upsert, and listCursorsByUser', async () => {
      expect(await fixture.sync.getCursor(wsA, 'dev_1')).toBeNull();

      const first = await fixture.sync.upsertCursor({
        workspaceId: wsA,
        deviceId: 'dev_1',
        userId: userA,
        lastSeq: 5,
      });
      expect(first.lastSeq).toBe(5);
      expect(first.lastPushedAt).toBeNull();

      fixture.advanceTime?.(1000);
      const pushedAt = fixture.clock?.now() ?? new Date('2026-01-01T01:00:00.000Z');
      const updated = await fixture.sync.upsertCursor({
        workspaceId: wsA,
        deviceId: 'dev_1',
        userId: userA,
        lastSeq: 9,
        lastPushedAt: pushedAt,
      });
      expect(updated.id).toBe(first.id);
      expect(updated.lastSeq).toBe(9);
      expect(updated.lastPushedAt?.toISOString()).toBe(pushedAt.toISOString());

      await fixture.sync.upsertCursor({
        workspaceId: wsB,
        deviceId: 'dev_2',
        userId: userB,
        lastSeq: 2,
      });
      const userACursors = await fixture.sync.listCursorsByUser(userA);
      expect(userACursors).toHaveLength(1);
      expect(userACursors[0]?.deviceId).toBe('dev_1');
    });

    it('handles PluginRecordRepository versioning, soft delete, revival, listKeys, listByWorkspace, hardDeleteByWorkspace, and storage wrapper', async () => {
      const key = {
        workspaceId: wsA,
        pluginId: 'core.sample',
        namespace: 'prefs',
        key: 'theme',
      };
      expect(await fixture.pluginRecords.get(key)).toBeNull();

      const v1 = await fixture.pluginRecords.upsert({ ...key, value: { dark: true } });
      expect(v1.version).toBe(1);
      expect(v1.deletedAt).toBeNull();

      const v2 = await fixture.pluginRecords.upsert({ ...key, value: { dark: false } });
      expect(v2.version).toBe(2);
      expect((await fixture.pluginRecords.get(key))?.value).toEqual({ dark: false });

      await fixture.pluginRecords.upsert({
        ...key,
        key: 'theme.accent',
        value: 'violet',
      });
      await fixture.pluginRecords.upsert({
        ...key,
        key: 'sidebar',
        value: 'collapsed',
      });
      await fixture.pluginRecords.upsert({
        workspaceId: wsB,
        pluginId: 'core.sample',
        namespace: 'prefs',
        key: 'theme',
        value: { other: true },
      });

      expect(
        await fixture.pluginRecords.listKeys({
          workspaceId: wsA,
          pluginId: 'core.sample',
          namespace: 'prefs',
          prefix: 'theme',
        }),
      ).toEqual(['theme', 'theme.accent']);

      expect(await fixture.pluginRecords.softDelete(key)).toBe(true);
      expect(await fixture.pluginRecords.softDelete(key)).toBe(false);
      expect(await fixture.pluginRecords.get(key)).toBeNull();
      expect(
        await fixture.pluginRecords.listKeys({
          workspaceId: wsA,
          pluginId: 'core.sample',
          namespace: 'prefs',
        }),
      ).toEqual(['sidebar', 'theme.accent']);

      expect(await fixture.pluginRecords.listByWorkspace(wsA)).toHaveLength(2);
      expect(
        await fixture.pluginRecords.listByWorkspace(wsA, { includeDeleted: true }),
      ).toHaveLength(3);

      const revived = await fixture.pluginRecords.upsert({
        ...key,
        value: { revived: true },
      });
      expect(revived.deletedAt).toBeNull();
      expect(revived.version).toBeGreaterThan(v2.version);

      const storage = createRepositoryPluginStorage(
        fixture.pluginRecords,
        fixture.clock,
      );
      const scope = { workspaceId: wsA, pluginId: 'core.wrapper', namespace: 'kv' };
      await storage.set(scope, 'alpha', { count: 42 });
      expect(await storage.get<{ count: number }>(scope, 'alpha')).toEqual({
        count: 42,
      });
      expect(await storage.list(scope, 'al')).toEqual(['alpha']);
      await storage.delete(scope, 'alpha');
      expect(await storage.get(scope, 'alpha')).toBeNull();

      const deletedCount = await fixture.pluginRecords.hardDeleteByWorkspace(wsA);
      expect(deletedCount).toBe(4);
      expect(
        await fixture.pluginRecords.listByWorkspace(wsA, { includeDeleted: true }),
      ).toEqual([]);
      expect(await fixture.pluginRecords.listByWorkspace(wsB)).toHaveLength(1);
    });

    it('handles OutboxPort append, listPending, countPending, markFailed, and markSynced when provided', async () => {
      if (!fixture.outbox) {
        return;
      }

      const e1 = await fixture.outbox.append({
        workspaceId: wsA,
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: { name: 'A' },
      });
      const e2 = await fixture.outbox.append({
        workspaceId: wsA,
        entityType: 'document',
        entityId: 'doc_2',
        operation: 'upsert',
        payload: { name: 'B' },
      });
      await fixture.outbox.append({
        workspaceId: wsB,
        entityType: 'document',
        entityId: 'doc_3',
        operation: 'upsert',
        payload: { name: 'C' },
      });

      expect(await fixture.outbox.countPending(wsA)).toBe(2);
      expect(await fixture.outbox.countPending(wsB)).toBe(1);
      expect((await fixture.outbox.listPending(wsA, 10)).map((e) => e.id)).toEqual([
        e1.id,
        e2.id,
      ]);

      await fixture.outbox.markFailed([e1.id], 'network timeout');
      expect(await fixture.outbox.countPending(wsA)).toBe(1);
      const remaining = await fixture.outbox.listPending(wsA, 10);
      expect(remaining.map((e) => e.id)).toEqual([e2.id]);

      await fixture.outbox.markSynced([e2.id]);
      expect(await fixture.outbox.countPending(wsA)).toBe(0);
      expect(await fixture.outbox.listPending(wsA, 10)).toEqual([]);
    });
  });
}
