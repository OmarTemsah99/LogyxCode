import {
  pruneStaleCollaborators,
  type CollaboratorPresence,
} from './reconcile.js';

type PresenceListener = () => void;

function buildOverlaySignature(
  collaborators: ReadonlyMap<string, CollaboratorPresence>,
): string {
  const parts: string[] = [];
  for (const [key, c] of collaborators) {
    const hasCursor = c.cursor !== null ? 1 : 0;
    const chat = c.chatMessage ?? '';
    const sel = c.selectedIds.join(',');
    parts.push(`${key}|${c.name}|${c.color}|${hasCursor}|${chat}|${sel}`);
  }
  parts.sort();
  return parts.join(';');
}

export interface PresenceUpsertResult {
  readonly accepted: boolean;
  readonly intervalMs: number | null;
}

export class PresenceStore {
  private map = new Map<string, CollaboratorPresence>();
  private snapshot: readonly CollaboratorPresence[] = [];
  private overlaySnapshot: readonly CollaboratorPresence[] = [];
  private overlaySig = '';
  private lastSeqByKey = new Map<string, number>();
  private lastReceivedAtByKey = new Map<string, number>();
  private readonly listeners = new Set<PresenceListener>();
  private readonly countListeners = new Set<PresenceListener>();
  private readonly overlayListeners = new Set<PresenceListener>();

  public upsert(
    collabKey: string,
    presence: CollaboratorPresence,
    receivedAt = Date.now(),
  ): PresenceUpsertResult {
    const incomingSeq = presence.presenceSeq;
    if (typeof incomingSeq === 'number' && Number.isFinite(incomingSeq)) {
      const prevSeq = this.lastSeqByKey.get(collabKey);
      if (prevSeq !== undefined && incomingSeq <= prevSeq) {
        return { accepted: false, intervalMs: null };
      }
      this.lastSeqByKey.set(collabKey, incomingSeq);
    }

    const prevReceivedAt = this.lastReceivedAtByKey.get(collabKey);
    const intervalMs =
      prevReceivedAt !== undefined ? Math.max(0, receivedAt - prevReceivedAt) : null;
    this.lastReceivedAtByKey.set(collabKey, receivedAt);

    const prevCount = this.map.size;
    const pruned = pruneStaleCollaborators(this.map, receivedAt);
    pruned.set(collabKey, { ...presence, updatedAt: receivedAt });
    this.syncSeqMap(pruned);
    this.commitMap(pruned, prevCount);
    return { accepted: true, intervalMs };
  }

  public pruneStale(nowMs = Date.now(), ttlMs = 30_000): void {
    if (this.map.size === 0) return;
    const prevCount = this.map.size;
    const pruned = pruneStaleCollaborators(this.map, nowMs, ttlMs);
    if (pruned.size === prevCount) return;
    this.syncSeqMap(pruned);
    this.commitMap(pruned, prevCount);
  }

  public clear(): void {
    const prevCount = this.map.size;
    this.lastSeqByKey.clear();
    this.lastReceivedAtByKey.clear();
    if (prevCount === 0 && this.overlaySig === '') return;
    this.commitMap(new Map(), prevCount);
  }

  public getSnapshot(): readonly CollaboratorPresence[] {
    return this.snapshot;
  }

  public getOverlaySnapshot(): readonly CollaboratorPresence[] {
    return this.overlaySnapshot;
  }

  public getCount(): number {
    return this.map.size;
  }

  public subscribe(listener: PresenceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeCount(listener: PresenceListener): () => void {
    this.countListeners.add(listener);
    return () => {
      this.countListeners.delete(listener);
    };
  }

  public subscribeOverlay(listener: PresenceListener): () => void {
    this.overlayListeners.add(listener);
    return () => {
      this.overlayListeners.delete(listener);
    };
  }

  private syncSeqMap(nextMap: ReadonlyMap<string, CollaboratorPresence>): void {
    for (const key of Array.from(this.lastSeqByKey.keys())) {
      if (!nextMap.has(key)) {
        this.lastSeqByKey.delete(key);
        this.lastReceivedAtByKey.delete(key);
      }
    }
  }

  private commitMap(
    nextMap: Map<string, CollaboratorPresence>,
    prevCount: number,
  ): void {
    this.map = nextMap;
    const arr = Array.from(nextMap.values());
    this.snapshot = arr;
    for (const listener of this.listeners) {
      listener();
    }
    if (nextMap.size !== prevCount) {
      for (const listener of this.countListeners) {
        listener();
      }
    }
    const nextOverlaySig = buildOverlaySignature(nextMap);
    if (nextOverlaySig !== this.overlaySig) {
      this.overlaySig = nextOverlaySig;
      this.overlaySnapshot = arr;
      for (const listener of this.overlayListeners) {
        listener();
      }
    }
  }
}
