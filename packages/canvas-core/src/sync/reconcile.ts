import type {
  Camera,
  CanvasElement,
  FieldClockGroup,
  FieldClocks,
  Point,
} from '../model/types.js';

export const COLLABORATOR_COLORS: readonly string[] = [
  '#f43f5e',
  '#8b5cf6',
  '#06b6d4',
  '#f59e0b',
  '#10b981',
  '#ec4899',
  '#3b82f6',
];

export function getCollaboratorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % COLLABORATOR_COLORS.length;
  return COLLABORATOR_COLORS[index] ?? '#10b981';
}

export interface ElementLiveTransform {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly angle?: number | null;
}

export interface CollaboratorPresence {
  readonly userId: string;
  readonly clientId?: string | null;
  readonly presenceSeq?: number | null;
  readonly name: string;
  readonly color: string;
  readonly cursor: Point | null;
  readonly selectedIds: readonly string[];
  readonly camera?: Camera;
  readonly chatMessage?: string | null;
  readonly liveTransforms?: readonly ElementLiveTransform[];
  readonly updatedAt: number;
}

export function pruneStaleCollaborators(
  collaborators: ReadonlyMap<string, CollaboratorPresence>,
  nowMs: number,
  ttlMs = 30_000,
): Map<string, CollaboratorPresence> {
  const next = new Map<string, CollaboratorPresence>();
  for (const [id, collab] of collaborators) {
    if (nowMs - collab.updatedAt <= ttlMs) {
      next.set(id, collab);
    }
  }
  return next;
}

export interface ReconcileResult {
  readonly accepted: CanvasElement[];
  readonly rejected: CanvasElement[];
  readonly merged?: CanvasElement[];
}

export interface MergeConcurrentResult {
  readonly merged: CanvasElement;
  readonly changed: boolean;
  readonly acceptedRemote: boolean;
}

const FIELD_GROUPS: readonly FieldClockGroup[] = [
  'geom',
  'style',
  'text',
  'layout',
];

const GROUP_KEYS: Readonly<Record<FieldClockGroup, readonly string[]>> = {
  geom: [
    'x',
    'y',
    'width',
    'height',
    'angle',
    'points',
    'controlPoint',
    'startBinding',
    'endBinding',
    'routing',
    'pressures',
  ],
  style: ['style'],
  text: ['title', 'text', 'label'],
  layout: ['parentId', 'index', 'collapsed', 'expandedSize', 'locked'],
};

function hasAnyClock(clocks: FieldClocks | undefined): clocks is FieldClocks {
  if (!clocks) return false;
  return FIELD_GROUPS.some((g) => {
    const val = clocks[g];
    return typeof val === 'number' && Number.isFinite(val);
  });
}

function copyGroupProps(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  keys: readonly string[],
): void {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      target[key] = source[key];
    } else {
      delete target[key];
    }
  }
}

export function shouldAcceptRemoteElement(
  local: CanvasElement | undefined,
  remote: CanvasElement,
): boolean {
  if (!local) return true;
  if (remote.version > local.version) return true;
  if (remote.version < local.version) return false;
  return remote.versionNonce < local.versionNonce;
}

export function mergeConcurrentElements(
  local: CanvasElement,
  remote: CanvasElement,
): MergeConcurrentResult {
  const remoteWinsLww = shouldAcceptRemoteElement(local, remote);
  if (local.isDeleted || remote.isDeleted) {
    return {
      merged: remoteWinsLww ? remote : local,
      changed: remoteWinsLww,
      acceptedRemote: remoteWinsLww,
    };
  }
  const localClocks = local.fieldClocks;
  const remoteClocks = remote.fieldClocks;
  if (!hasAnyClock(localClocks) || !hasAnyClock(remoteClocks)) {
    return {
      merged: remoteWinsLww ? remote : local,
      changed: remoteWinsLww,
      acceptedRemote: remoteWinsLww,
    };
  }

  const remoteAhead = FIELD_GROUPS.some(
    (g) => (remoteClocks[g] ?? 0) > (localClocks[g] ?? 0),
  );
  const localAhead = FIELD_GROUPS.some(
    (g) => (localClocks[g] ?? 0) > (remoteClocks[g] ?? 0),
  );
  if (!remoteAhead || !localAhead) {
    return {
      merged: remoteWinsLww ? remote : local,
      changed: remoteWinsLww,
      acceptedRemote: remoteWinsLww,
    };
  }

  const base = remoteWinsLww
    ? ({ ...remote } as Record<string, unknown>)
    : ({ ...local } as Record<string, unknown>);
  const localRec = local as unknown as Record<string, unknown>;
  const remoteRec = remote as unknown as Record<string, unknown>;
  const mergedClocks: Partial<Record<FieldClockGroup, number>> = {};

  for (const group of FIELD_GROUPS) {
    const lClock = localClocks[group] ?? 0;
    const rClock = remoteClocks[group] ?? 0;
    if (lClock === 0 && rClock === 0) continue;
    const takeRemote = rClock > lClock || (rClock === lClock && remoteWinsLww);
    copyGroupProps(base, takeRemote ? remoteRec : localRec, GROUP_KEYS[group]);
    mergedClocks[group] = Math.max(lClock, rClock);
  }

  base.fieldClocks = mergedClocks;
  base.version = Math.max(local.version, remote.version) + 1;
  base.versionNonce = remote.versionNonce;
  base.updatedAt = Math.max(local.updatedAt, remote.updatedAt);

  return {
    merged: base as unknown as CanvasElement,
    changed: true,
    acceptedRemote: false,
  };
}

export function reconcileElements(
  localMap: ReadonlyMap<string, CanvasElement>,
  remoteElements: readonly CanvasElement[],
): ReconcileResult {
  const accepted: CanvasElement[] = [];
  const rejected: CanvasElement[] = [];
  const merged: CanvasElement[] = [];

  for (const remote of remoteElements) {
    const local = localMap.get(remote.id);
    if (!local) {
      accepted.push(remote);
      continue;
    }
    const result = mergeConcurrentElements(local, remote);
    if (result.acceptedRemote) {
      accepted.push(result.merged);
    } else if (result.changed) {
      merged.push(result.merged);
    } else {
      rejected.push(remote);
    }
  }

  return { accepted, rejected, merged };
}
