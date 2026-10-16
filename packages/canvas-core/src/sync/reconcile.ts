import type { Camera, CanvasElement, Point } from '../model/types.js';

export interface CollaboratorPresence {
  readonly userId: string;
  readonly name: string;
  readonly color: string;
  readonly cursor: Point | null;
  readonly selectedIds: readonly string[];
  readonly camera?: Camera;
  readonly updatedAt: number;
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
