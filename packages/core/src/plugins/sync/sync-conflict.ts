import type {
  SyncChangeEntity,
  SyncConflictResolution,
  SyncMutationOperation,
  SyncPushMutationInput,
} from '../../domain/entities.js';
import { shouldAcceptBoardOp } from '../thoughts-board/board-helpers.js';

export interface ResolvedSyncMutation {
  readonly status: 'applied' | 'conflict_resolved';
  readonly resolution: Exclude<SyncConflictResolution, 'deduplicated'>;
  readonly effectiveOperation: SyncMutationOperation;
  readonly resolvedPayload: Record<string, unknown>;
  readonly serverVersion: number;
  readonly shouldApply: boolean;
}

interface BlockOpRecord extends Record<string, unknown> {
  id: string;
  _deleted?: boolean;
}

interface BoardVersionPair {
  version: number;
  versionNonce: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isBlockOp(value: unknown): value is BlockOpRecord {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0;
}

function readBaseBlocks(payload: Record<string, unknown>): Array<Record<string, unknown>> {
  if (Array.isArray(payload.content)) {
    return payload.content.filter(isRecord);
  }
  if (Array.isArray(payload.blocks)) {
    return payload.blocks.filter(isRecord);
  }
  return [];
}

function mergeDocumentBlocks(
  serverPayload: Record<string, unknown>,
  clientPayload: Record<string, unknown>,
  changes: unknown[],
): Record<string, unknown> {
  const blocks: Array<Record<string, unknown> | null> = readBaseBlocks(serverPayload).map(
    (block) => ({ ...block }),
  );
  const indexById = new Map<string, number>();

  for (let i = 0; i < blocks.length; i += 1) {
    const id = blocks[i]?.id;
    if (typeof id === 'string') {
      indexById.set(id, i);
    }
  }

  for (const rawOp of changes) {
    if (!isBlockOp(rawOp)) {
      continue;
    }
    const existingIdx = indexById.get(rawOp.id);
    if (rawOp._deleted) {
      if (existingIdx !== undefined) {
        blocks[existingIdx] = null;
        indexById.delete(rawOp.id);
      }
      continue;
    }
    const nextBlock = { ...rawOp };
    delete nextBlock._deleted;
    if (existingIdx !== undefined) {
      blocks[existingIdx] = nextBlock;
    } else {
      blocks.push(nextBlock);
      indexById.set(rawOp.id, blocks.length - 1);
    }
  }

  const mergedContent = blocks.filter(
    (block): block is Record<string, unknown> => block !== null,
  );
  const clientExtras = { ...clientPayload };
  delete clientExtras.changes;

  return {
    ...serverPayload,
    ...clientExtras,
    content: mergedContent,
  };
}

function readBoardVersionPair(payload: Record<string, unknown>): BoardVersionPair | null {
  if (
    typeof payload.version === 'number' &&
    Number.isFinite(payload.version) &&
    typeof payload.versionNonce === 'number' &&
    Number.isFinite(payload.versionNonce)
  ) {
    return { version: payload.version, versionNonce: payload.versionNonce };
  }
  return null;
}

function parseTimestampMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string' && value.length > 0) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function resolveBoardElementMutation(
  input: SyncPushMutationInput,
  latest: SyncChangeEntity,
  incoming: BoardVersionPair,
  existing: BoardVersionPair,
): ResolvedSyncMutation {
  if (shouldAcceptBoardOp(existing, incoming)) {
    return {
      status: 'conflict_resolved',
      resolution: 'merged_board_element',
      effectiveOperation: input.operation,
      resolvedPayload: input.payload,
      serverVersion: latest.serverVersion + 1,
      shouldApply: true,
    };
  }
  return {
    status: 'conflict_resolved',
    resolution: 'server_wins_lww',
    effectiveOperation: latest.operation,
    resolvedPayload: latest.payload,
    serverVersion: latest.serverVersion,
    shouldApply: false,
  };
}

function resolveLwwMutation(
  input: SyncPushMutationInput,
  latest: SyncChangeEntity,
  incomingDeviceId?: string,
): ResolvedSyncMutation {
  const clientMs =
    parseTimestampMs(input.clientUpdatedAt) ??
    parseTimestampMs(input.payload.updatedAt);
  const latestPayloadMs = parseTimestampMs(latest.payload.updatedAt);
  const serverMs = latestPayloadMs ?? (latest.createdAt.getTime() || 0);
  const isSameDeviceSequential =
    typeof incomingDeviceId === 'string' &&
    incomingDeviceId.length > 0 &&
    latest.deviceId === incomingDeviceId &&
    clientMs !== null &&
    latestPayloadMs !== null &&
    clientMs >= latestPayloadMs;

  if ((clientMs !== null && clientMs > serverMs) || isSameDeviceSequential) {
    return {
      status: 'conflict_resolved',
      resolution: 'client_wins_lww',
      effectiveOperation: input.operation,
      resolvedPayload: input.payload,
      serverVersion: latest.serverVersion + 1,
      shouldApply: true,
    };
  }

  return {
    status: 'conflict_resolved',
    resolution: 'server_wins_lww',
    effectiveOperation: latest.operation,
    resolvedPayload: latest.payload,
    serverVersion: latest.serverVersion,
    shouldApply: false,
  };
}

export function resolveSyncMutation(
  input: SyncPushMutationInput,
  latestServerChange: SyncChangeEntity | null,
  incomingDeviceId?: string,
): ResolvedSyncMutation {
  if (!latestServerChange) {
    return {
      status: 'applied',
      resolution: 'applied',
      effectiveOperation: input.operation,
      resolvedPayload: input.payload,
      serverVersion: 1,
      shouldApply: true,
    };
  }

  if (
    input.entityType === 'document' &&
    input.operation === 'upsert' &&
    Array.isArray(input.payload.changes)
  ) {
    const nextVersion = latestServerChange.serverVersion + 1;
    const mergedPayload = mergeDocumentBlocks(
      latestServerChange.payload,
      input.payload,
      input.payload.changes,
    );
    return {
      status: 'conflict_resolved',
      resolution: 'merged_blocks',
      effectiveOperation: 'upsert',
      resolvedPayload: { ...mergedPayload, version: nextVersion },
      serverVersion: nextVersion,
      shouldApply: true,
    };
  }

  if (input.entityType === 'boardElement') {
    const incoming = readBoardVersionPair(input.payload);
    const existing = readBoardVersionPair(latestServerChange.payload);
    if (incoming && existing) {
      return resolveBoardElementMutation(
        input,
        latestServerChange,
        incoming,
        existing,
      );
    }
  }

  if (
    typeof input.baseVersion === 'number' &&
    input.baseVersion === latestServerChange.serverVersion
  ) {
    return {
      status: 'applied',
      resolution: 'applied',
      effectiveOperation: input.operation,
      resolvedPayload: input.payload,
      serverVersion: latestServerChange.serverVersion + 1,
      shouldApply: true,
    };
  }

  return resolveLwwMutation(input, latestServerChange, incomingDeviceId);
}
