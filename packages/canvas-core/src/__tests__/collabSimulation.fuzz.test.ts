import { describe, expect, it } from '@jest/globals';
import {
  createCardElement,
  nextHlcMs,
  PresenceStore,
  resetHlcForTests,
  SceneStore,
  type CanvasElement,
} from '../index.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

interface SimulatedPacket {
  readonly deliverAt: number;
  readonly toPeer: number;
  readonly fromPeer: number;
  readonly element: CanvasElement;
}

describe('Multiplayer collab deterministic simulation & convergence', () => {
  it('converges across 3 peers with ±4s clock skew, packet reordering/drops, and concurrent edits without echo loops', () => {
    resetHlcForTests();
    const realDateNow = Date.now;
    const rng = createSeededRng(0xc011ab42);
    const clockSkewMs = [-4_000, 0, 4_000] as const;

    const initialCards = [
      createCardElement({ id: 'card-0', x: 0, y: 0, title: 'Shared A', text: 'Init A' }),
      createCardElement({ id: 'card-1', x: 250, y: 0, title: 'Shared B', text: 'Init B' }),
      createCardElement({ id: 'card-2', x: 0, y: 200, title: 'Shared C', text: 'Init C' }),
    ];

    const peers = [
      new SceneStore(initialCards),
      new SceneStore(initialCards),
      new SceneStore(initialCards),
    ];
    const syncedMaps = peers.map(
      (store) =>
        new Map<string, string>(
          Array.from(store.getState().elements.entries()).map(([id, el]) => [
            id,
            `${el.version}:${el.versionNonce}:${el.isDeleted ? 1 : 0}`,
          ]),
        ),
    );
    const sigOf = (el: CanvasElement): string =>
      `${el.version}:${el.versionNonce}:${el.isDeleted ? 1 : 0}`;

    let echoLoops = 0;
    let suppressDirty = false;
    for (let p = 0; p < peers.length; p += 1) {
      peers[p]!.subscribe(() => {
        if (suppressDirty) return;
        for (const [id, el] of peers[p]!.getState().elements) {
          if (syncedMaps[p]!.get(id) !== sigOf(el)) {
            // Only legitimate local edits differ from syncedMaps outside remote apply.
            echoLoops += 1;
          }
        }
      });
    }

    const queue: SimulatedPacket[] = [];
    const broadcast = (fromPeer: number, element: CanvasElement, tick: number): void => {
      syncedMaps[fromPeer]!.set(element.id, sigOf(element));
      for (let toPeer = 0; toPeer < peers.length; toPeer += 1) {
        if (toPeer === fromPeer) continue;
        // 15% packet drop rate; final reconciliation catch-up restores dropped state.
        if (rng() < 0.15) continue;
        const jitter = Math.floor(rng() * 12);
        queue.push({
          deliverAt: tick + 1 + jitter,
          toPeer,
          fromPeer,
          element,
        });
      }
    };

    try {
      for (let tick = 0; tick < 60; tick += 1) {
        const peerIdx = tick % peers.length;
        Date.now = () => 1_700_000_000_000 + tick * 25 + (clockSkewMs[peerIdx] ?? 0);

        const cardIdx = Math.floor(rng() * initialCards.length);
        const cardId = `card-${cardIdx}`;
        const store = peers[peerIdx]!;
        const current = store.getState().elements.get(cardId)!;

        // Exercise simultaneous geom & text mutations on the same and different cards.
        if (rng() < 0.5) {
          const nextX = Math.round(current.x + (rng() * 60 - 30));
          const nextY = Math.round(current.y + (rng() * 60 - 30));
          suppressDirty = true;
          const [updated] = store.upsertElements([
            {
              ...current,
              x: nextX,
              y: nextY,
              updatedAt: nextHlcMs(),
            },
          ]);
          suppressDirty = false;
          if (updated) broadcast(peerIdx, updated, tick);
        } else {
          suppressDirty = true;
          const [updated] = store.upsertElements([
            {
              ...current,
              title: `T${tick}-P${peerIdx}`,
              updatedAt: nextHlcMs(),
            },
          ]);
          suppressDirty = false;
          if (updated) broadcast(peerIdx, updated, tick);
        }

        // Deliver any packets scheduled up to this tick in randomized order.
        for (let i = queue.length - 1; i >= 0; i -= 1) {
          const pkt = queue[i]!;
          if (pkt.deliverAt > tick) continue;
          queue.splice(i, 1);
          const targetStore = peers[pkt.toPeer]!;
          suppressDirty = true;
          const res = targetStore.applyRemoteElements([pkt.element]);
          for (const acc of res.accepted) {
            syncedMaps[pkt.toPeer]!.set(acc.id, sigOf(acc));
          }
          suppressDirty = false;
          for (const merged of res.merged ?? []) {
            broadcast(pkt.toPeer, merged, tick);
          }
          // Verify no un-synced remote echo leaked after apply.
          for (const [id, el] of targetStore.getState().elements) {
            if (
              res.accepted.some((a) => a.id === id) &&
              syncedMaps[pkt.toPeer]!.get(id) !== sigOf(el)
            ) {
              echoLoops += 1;
            }
          }
        }
      }

      // Final full mesh anti-entropy catch-up simulating reconnect sync.
      for (const pkt of queue) {
        suppressDirty = true;
        const res = peers[pkt.toPeer]!.applyRemoteElements([pkt.element]);
        for (const acc of res.accepted) {
          syncedMaps[pkt.toPeer]!.set(acc.id, sigOf(acc));
        }
        suppressDirty = false;
        for (const merged of res.merged ?? []) {
          syncedMaps[pkt.toPeer]!.set(merged.id, sigOf(merged));
          for (let j = 0; j < peers.length; j += 1) {
            if (j === pkt.toPeer) continue;
            suppressDirty = true;
            const mRes = peers[j]!.applyRemoteElements([merged]);
            for (const acc of mRes.accepted) {
              syncedMaps[j]!.set(acc.id, sigOf(acc));
            }
            suppressDirty = false;
          }
        }
      }
      for (let round = 0; round < 3; round += 1) {
        for (let src = 0; src < peers.length; src += 1) {
          const snapshot = Array.from(peers[src]!.getState().elements.values());
          for (let dst = 0; dst < peers.length; dst += 1) {
            if (src === dst) continue;
            suppressDirty = true;
            const res = peers[dst]!.applyRemoteElements(snapshot);
            for (const acc of res.accepted) {
              syncedMaps[dst]!.set(acc.id, sigOf(acc));
            }
            suppressDirty = false;
          }
        }
      }

      // All 3 peers must converge identically on every card's version, coords, and title.
      for (const card of initialCards) {
        const p0 = peers[0]!.getState().elements.get(card.id)!;
        const p1 = peers[1]!.getState().elements.get(card.id)!;
        const p2 = peers[2]!.getState().elements.get(card.id)!;
        expect({
          x: p1.x,
          y: p1.y,
          title: (p1 as { title?: string }).title,
          version: p1.version,
          versionNonce: p1.versionNonce,
        }).toEqual({
          x: p0.x,
          y: p0.y,
          title: (p0 as { title?: string }).title,
          version: p0.version,
          versionNonce: p0.versionNonce,
        });
        expect({
          x: p2.x,
          y: p2.y,
          title: (p2 as { title?: string }).title,
          version: p2.version,
          versionNonce: p2.versionNonce,
        }).toEqual({
          x: p0.x,
          y: p0.y,
          title: (p0 as { title?: string }).title,
          version: p0.version,
          versionNonce: p0.versionNonce,
        });
      }
      expect(echoLoops).toBe(0);
    } finally {
      Date.now = realDateNow;
    }
  });

  it('rebases simultaneous same-card drag onto deferred remote text edit without losing either change', () => {
    resetHlcForTests();
    const base = createCardElement({ id: 'card-reb', x: 10, y: 20, title: 'Before' });
    const store = new SceneStore([base]);

    store.setLocalInteraction('gesture', ['card-reb']);
    store.moveElements(['card-reb'], { x: 120, y: 80 });

    const remoteTitleEdit = {
      ...base,
      title: 'Remote Title',
      version: 2,
      versionNonce: 1,
      fieldClocks: { text: nextHlcMs() + 500 },
    };
    const deferredRes = store.applyRemoteElements([remoteTitleEdit]);
    expect(deferredRes.accepted).toHaveLength(0);

    const flushed = store.setLocalInteraction('gesture', []);
    expect(flushed.merged).toHaveLength(1);
    const merged = store.getState().elements.get('card-reb') as typeof base;
    expect(merged.x).toBe(130);
    expect(merged.y).toBe(100);
    expect(merged.title).toBe('Remote Title');
    expect(merged.version).toBe(3);
  });

  it('rejects out-of-order presenceSeq packets and avoids overlay notifications on pure cursor moves', () => {
    const presence = new PresenceStore();
    let allEvents = 0;
    let overlayEvents = 0;
    presence.subscribe(() => {
      allEvents += 1;
    });
    presence.subscribeOverlay(() => {
      overlayEvents += 1;
    });

    const first = presence.upsert('client-a', {
      userId: 'u-a',
      clientId: 'client-a',
      presenceSeq: 5,
      name: 'Alice',
      color: '#10b981',
      cursor: { x: 10, y: 20 },
      selectedIds: [],
      updatedAt: 1000,
    }, 1000);
    expect(first.accepted).toBe(true);
    expect(allEvents).toBe(1);
    expect(overlayEvents).toBe(1);

    const stale = presence.upsert('client-a', {
      userId: 'u-a',
      clientId: 'client-a',
      presenceSeq: 4,
      name: 'Alice',
      color: '#10b981',
      cursor: { x: 99, y: 99 },
      selectedIds: [],
      updatedAt: 1010,
    }, 1010);
    expect(stale.accepted).toBe(false);
    expect(presence.getSnapshot()[0]?.cursor).toEqual({ x: 10, y: 20 });

    const moved = presence.upsert('client-a', {
      userId: 'u-a',
      clientId: 'client-a',
      presenceSeq: 6,
      name: 'Alice',
      color: '#10b981',
      cursor: { x: 40, y: 50 },
      selectedIds: [],
      updatedAt: 1033,
    }, 1033);
    expect(moved.accepted).toBe(true);
    expect(moved.intervalMs).toBe(33);
    expect(allEvents).toBe(2);
    expect(overlayEvents).toBe(1);
  });
});
