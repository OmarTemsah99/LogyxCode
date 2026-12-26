import type { Camera, CanvasElement, Point } from '../model/types.js';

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

export interface CollaboratorPresence {
  readonly userId: string;
  readonly name: string;
  readonly color: string;
  readonly cursor: Point | null;
  readonly selectedIds: readonly string[];
  readonly camera?: Camera;
  readonly chatMessage?: string | null;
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

export function reconcileElements(
  localMap: ReadonlyMap<string, CanvasElement>,
  remoteElements: readonly CanvasElement[],
): ReconcileResult {
  const accepted: CanvasElement[] = [];
  const rejected: CanvasElement[] = [];

  for (const remote of remoteElements) {
    const local = localMap.get(remote.id);
    if (shouldAcceptRemoteElement(local, remote)) {
      accepted.push(remote);
    } else {
      rejected.push(remote);
    }
  }

  return { accepted, rejected };
}
