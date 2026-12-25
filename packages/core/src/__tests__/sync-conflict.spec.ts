import { describe, expect, it } from '@jest/globals';
import type { SyncChangeEntity } from '../domain/entities.js';
import { resolveSyncMutation } from '../plugins/sync/sync-conflict.js';

function makeServerChange(
  overrides: Partial<SyncChangeEntity> = {},
): SyncChangeEntity {
  return {
    id: 'chg_1',
    workspaceId: 'ws_1',
    seq: 1,
    entityType: 'document',
    entityId: 'doc_1',
    operation: 'upsert',
    payload: {},
    mutationId: 'mut_server',
    deviceId: 'dev_server',
    actorId: 'u_1',
    baseVersion: null,
    serverVersion: 1,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    ...overrides,
  };
}

describe('resolveSyncMutation', () => {
  it('applies cleanly when no prior server change exists', () => {
    const res = resolveSyncMutation(
      {
        mutationId: 'm1',
        entityType: 'project',
        entityId: 'p1',
        operation: 'upsert',
        payload: { name: 'Alpha' },
      },
      null,
    );
    expect(res).toEqual({
      status: 'applied',
      resolution: 'applied',
      effectiveOperation: 'upsert',
      resolvedPayload: { name: 'Alpha' },
      serverVersion: 1,
      shouldApply: true,
    });
  });

  it('merges non-overlapping document block ops and deletes tombstoned blocks', () => {
    const server = makeServerChange({
      serverVersion: 3,
      payload: {
        name: 'Spec',
        content: [
          { id: 'b1', type: 'paragraph', text: 'Server B1' },
          { id: 'b2', type: 'paragraph', text: 'Server B2' },
          { id: 'b3', type: 'paragraph', text: 'To delete' },
        ],
      },
    });

    const res = resolveSyncMutation(
      {
        mutationId: 'm_blocks',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        baseVersion: 2,
        payload: {
          changes: [
            { id: 'b2', type: 'paragraph', text: 'Client B2 updated' },
            { id: 'b3', _deleted: true },
            { id: 'b4', type: 'paragraph', text: 'Client B4 added' },
          ],
        },
      },
      server,
    );

    expect(res.status).toBe('conflict_resolved');
    expect(res.resolution).toBe('merged_blocks');
    expect(res.serverVersion).toBe(4);
    expect(res.shouldApply).toBe(true);
    expect(res.resolvedPayload.name).toBe('Spec');
    expect(res.resolvedPayload.version).toBe(4);
    expect(res.resolvedPayload.content).toEqual([
      { id: 'b1', type: 'paragraph', text: 'Server B1' },
      { id: 'b2', type: 'paragraph', text: 'Client B2 updated' },
      { id: 'b4', type: 'paragraph', text: 'Client B4 added' },
    ]);
  });

  it('falls back to payload.blocks when merging document block ops', () => {
    const server = makeServerChange({
      serverVersion: 1,
      payload: {
        blocks: [{ id: 'b1', text: 'Original' }],
      },
    });

    const res = resolveSyncMutation(
      {
        mutationId: 'm_blocks_2',
        entityType: 'document',
        entityId: 'doc_1',
        operation: 'upsert',
        payload: {
          changes: [{ id: 'b2', text: 'New block' }],
        },
      },
      server,
    );

    expect(res.resolution).toBe('merged_blocks');
    expect(res.resolvedPayload.content).toEqual([
      { id: 'b1', text: 'Original' },
      { id: 'b2', text: 'New block' },
    ]);
  });

  it('resolves boardElement conflicts using shouldAcceptBoardOp (version + versionNonce)', () => {
    const server = makeServerChange({
      entityType: 'boardElement',
      entityId: 'el_1',
      serverVersion: 2,
      payload: { id: 'el_1', version: 5, versionNonce: 200, data: { text: 'server' } },
    });

    const acceptedHigher = resolveSyncMutation(
      {
        mutationId: 'm_el_1',
        entityType: 'boardElement',
        entityId: 'el_1',
        operation: 'upsert',
        payload: { id: 'el_1', version: 6, versionNonce: 999, data: { text: 'client' } },
      },
      server,
    );
    expect(acceptedHigher.resolution).toBe('merged_board_element');
    expect(acceptedHigher.shouldApply).toBe(true);
    expect(acceptedHigher.serverVersion).toBe(3);

    const acceptedTieBreak = resolveSyncMutation(
      {
        mutationId: 'm_el_2',
        entityType: 'boardElement',
        entityId: 'el_1',
        operation: 'upsert',
        payload: { id: 'el_1', version: 5, versionNonce: 100, data: { text: 'tie win' } },
      },
      server,
    );
    expect(acceptedTieBreak.resolution).toBe('merged_board_element');
    expect(acceptedTieBreak.shouldApply).toBe(true);

    const rejected = resolveSyncMutation(
      {
        mutationId: 'm_el_3',
        entityType: 'boardElement',
        entityId: 'el_1',
        operation: 'upsert',
        payload: { id: 'el_1', version: 5, versionNonce: 300, data: { text: 'lose' } },
      },
      server,
    );
    expect(rejected.resolution).toBe('server_wins_lww');
    expect(rejected.shouldApply).toBe(false);
    expect(rejected.resolvedPayload).toEqual(server.payload);
  });

  it('applies fast-path when baseVersion matches serverVersion', () => {
    const server = makeServerChange({
      entityType: 'kanbanTicket',
      entityId: 't_1',
      serverVersion: 4,
      payload: { title: 'Old' },
    });

    const res = resolveSyncMutation(
      {
        mutationId: 'm_fast',
        entityType: 'kanbanTicket',
        entityId: 't_1',
        operation: 'upsert',
        baseVersion: 4,
        payload: { title: 'New' },
      },
      server,
    );

    expect(res.status).toBe('applied');
    expect(res.resolution).toBe('applied');
    expect(res.serverVersion).toBe(5);
    expect(res.shouldApply).toBe(true);
  });

  it('uses deterministic LWW with server winning ties', () => {
    const server = makeServerChange({
      entityType: 'pluginRecord',
      entityId: 'p:ns:k',
      serverVersion: 2,
      payload: { pluginId: 'p', namespace: 'ns', key: 'k', value: 'server' },
      createdAt: new Date('2026-01-01T12:00:00.000Z'),
    });

    const clientNewer = resolveSyncMutation(
      {
        mutationId: 'm_win',
        entityType: 'pluginRecord',
        entityId: 'p:ns:k',
        operation: 'upsert',
        baseVersion: 1,
        clientUpdatedAt: '2026-01-01T12:05:00.000Z',
        payload: { pluginId: 'p', namespace: 'ns', key: 'k', value: 'client' },
      },
      server,
    );
    expect(clientNewer.resolution).toBe('client_wins_lww');
    expect(clientNewer.shouldApply).toBe(true);
    expect(clientNewer.serverVersion).toBe(3);

    const tie = resolveSyncMutation(
      {
        mutationId: 'm_tie',
        entityType: 'pluginRecord',
        entityId: 'p:ns:k',
        operation: 'upsert',
        baseVersion: 1,
        clientUpdatedAt: '2026-01-01T12:00:00.000Z',
        payload: { pluginId: 'p', namespace: 'ns', key: 'k', value: 'tie' },
      },
      server,
    );
    expect(tie.resolution).toBe('server_wins_lww');
    expect(tie.shouldApply).toBe(false);
    expect(tie.resolvedPayload).toEqual(server.payload);

    const clientOlder = resolveSyncMutation(
      {
        mutationId: 'm_old',
        entityType: 'pluginRecord',
        entityId: 'p:ns:k',
        operation: 'upsert',
        baseVersion: 1,
        clientUpdatedAt: '2026-01-01T11:55:00.000Z',
        payload: { pluginId: 'p', namespace: 'ns', key: 'k', value: 'old' },
      },
      server,
    );
    expect(clientOlder.resolution).toBe('server_wins_lww');
    expect(clientOlder.shouldApply).toBe(false);
  });

  it('compares LWW against latest payload.updatedAt instead of server receipt time and allows same-device sequential ties', () => {
    const serverCreatedOfflineThenReceivedLater = makeServerChange({
      entityType: 'document',
      entityId: 'doc_offline',
      deviceId: 'dev_desktop',
      serverVersion: 1,
      payload: {
        name: 'Roadmap',
        rawContent: 'Drafting...',
        updatedAt: '2026-01-01T10:00:00.000Z',
      },
      createdAt: new Date('2026-01-01T10:20:00.000Z'),
    });

    const offlineFollowUpUpdate = resolveSyncMutation(
      {
        mutationId: 'm_followup',
        entityType: 'document',
        entityId: 'doc_offline',
        operation: 'upsert',
        clientUpdatedAt: '2026-01-01T10:00:00.400Z',
        payload: {
          name: 'Roadmap',
          rawContent: 'Full content',
          updatedAt: '2026-01-01T10:00:00.400Z',
        },
      },
      serverCreatedOfflineThenReceivedLater,
      'dev_desktop',
    );
    expect(offlineFollowUpUpdate.resolution).toBe('client_wins_lww');
    expect(offlineFollowUpUpdate.shouldApply).toBe(true);
    expect(offlineFollowUpUpdate.serverVersion).toBe(2);

    const sameDeviceTie = resolveSyncMutation(
      {
        mutationId: 'm_same_dev_tie',
        entityType: 'document',
        entityId: 'doc_offline',
        operation: 'upsert',
        clientUpdatedAt: '2026-01-01T10:00:00.000Z',
        payload: {
          name: 'Roadmap',
          rawContent: 'Updated in same ms',
          updatedAt: '2026-01-01T10:00:00.000Z',
        },
      },
      serverCreatedOfflineThenReceivedLater,
      'dev_desktop',
    );
    expect(sameDeviceTie.resolution).toBe('client_wins_lww');
    expect(sameDeviceTie.shouldApply).toBe(true);

    const crossDeviceTie = resolveSyncMutation(
      {
        mutationId: 'm_other_dev_tie',
        entityType: 'document',
        entityId: 'doc_offline',
        operation: 'upsert',
        clientUpdatedAt: '2026-01-01T10:00:00.000Z',
        payload: {
          name: 'Roadmap',
          rawContent: 'Other device tie',
          updatedAt: '2026-01-01T10:00:00.000Z',
        },
      },
      serverCreatedOfflineThenReceivedLater,
      'dev_other',
    );
    expect(crossDeviceTie.resolution).toBe('server_wins_lww');
    expect(crossDeviceTie.shouldApply).toBe(false);
  });
});
