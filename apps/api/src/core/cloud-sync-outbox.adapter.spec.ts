import { describe, expect, it, jest } from '@jest/globals';
import type { LoggerPort, SyncRepository } from '@logyx/core';
import { CloudSyncChangeOutboxAdapter } from './cloud-sync-outbox.adapter.js';

describe('CloudSyncChangeOutboxAdapter', () => {
  const fixedNow = new Date('2026-12-25T18:00:00.000Z');

  function makeHarness() {
    const appendChange = jest.fn<SyncRepository['appendChange']>(async (input) => ({
      id: 'chg_1',
      workspaceId: input.workspaceId,
      seq: 1,
      entityType: input.entityType,
      entityId: input.entityId,
      operation: input.operation,
      payload: input.payload,
      mutationId: input.mutationId,
      deviceId: input.deviceId,
      actorId: input.actorId,
      baseVersion: input.baseVersion ?? null,
      serverVersion: input.serverVersion,
      createdAt: fixedNow,
    }));
    const logger: LoggerPort = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };
    const onChangeAppended = jest.fn(async () => undefined);
    const adapter = new CloudSyncChangeOutboxAdapter({
      syncRepo: { appendChange } as unknown as SyncRepository,
      ids: { cuid: () => 'cid_1', uuid: () => 'uid_1' },
      clock: { now: () => fixedNow },
      logger,
      onChangeAppended,
    });
    return { adapter, appendChange, logger, onChangeAppended };
  }

  it('appends web mutations with actorId into SyncChange as cloud-web', async () => {
    const { adapter, appendChange, onChangeAppended } = makeHarness();

    const result = await adapter.append({
      workspaceId: 'ws_cloud_1',
      entityType: 'document',
      entityId: 'doc_1',
      operation: 'upsert',
      payload: { id: 'doc_1', name: 'Note' },
      actorId: 'u_owner',
    });

    expect(result.status).toBe('synced');
    expect(appendChange).toHaveBeenCalledWith({
      workspaceId: 'ws_cloud_1',
      entityType: 'document',
      entityId: 'doc_1',
      operation: 'upsert',
      payload: { id: 'doc_1', name: 'Note' },
      mutationId: 'cloud:cid_1',
      deviceId: 'cloud-web',
      actorId: 'u_owner',
      serverVersion: 1,
      createdAt: fixedNow,
      skipDuplicateCheck: true,
    });
    expect(onChangeAppended).toHaveBeenCalledWith({
      workspaceId: 'ws_cloud_1',
      latestSeq: 1,
      entityType: 'document',
      deviceId: 'cloud-web',
    });
    expect(await adapter.listPending()).toEqual([]);
    expect(await adapter.countPending()).toBe(0);
    await expect(adapter.markSynced()).resolves.toBeUndefined();
    await expect(adapter.markFailed()).resolves.toBeUndefined();
  });

  it('skips entries without actorId or targeting the local placeholder workspace', async () => {
    const { adapter, appendChange } = makeHarness();

    await adapter.append({
      workspaceId: 'ws_cloud_1',
      entityType: 'project',
      entityId: 'p_1',
      operation: 'upsert',
      payload: {},
    });
    await adapter.append({
      workspaceId: 'local',
      entityType: 'project',
      entityId: 'p_2',
      operation: 'upsert',
      payload: {},
      actorId: 'u_owner',
    });

    expect(appendChange).not.toHaveBeenCalled();
  });

  it('logs a warning and resolves cleanly when appendChange fails', async () => {
    const { adapter, appendChange, logger } = makeHarness();
    appendChange.mockRejectedValueOnce(new Error('DB transient failure'));

    const res = await adapter.append({
      workspaceId: 'ws_cloud_1',
      entityType: 'folder',
      entityId: 'f_1',
      operation: 'delete',
      payload: { id: 'f_1' },
      actorId: 'u_owner',
    });

    expect(res.status).toBe('synced');
    expect(logger.warn).toHaveBeenCalledWith(
      'Failed to record cloud sync change',
      expect.objectContaining({
        workspaceId: 'ws_cloud_1',
        entityType: 'folder',
        entityId: 'f_1',
        error: 'DB transient failure',
      }),
    );
  });
});
