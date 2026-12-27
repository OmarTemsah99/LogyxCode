import { describe, expect, it } from '@jest/globals';
import { snapPointToGrid } from '../geometry/math.js';
import {
  COMPACT_CONTAINER_SIZE,
  createCardElement,
  createContainerElement,
  type ContainerElement,
} from '../model/types.js';
import { getStrokeDasharray } from '../render/rough.js';
import { computeLayerOrderOps, computeReparentOp } from '../store/sceneMutations.js';
import { SceneStore } from '../store/sceneStore.js';
import {
  COLLABORATOR_COLORS,
  getCollaboratorColor,
  pruneStaleCollaborators,
  type CollaboratorPresence,
} from '../sync/reconcile.js';


describe('SceneStore, collapse/expand, history, and LWW reconciliation', () => {
  it('should upsert elements, move a container with all its descendants, and undo/redo locally', () => {
    const bubble = createContainerElement({
      id: 'bubble-1',
      x: 100,
      y: 100,
      width: 600,
      height: 450,
    });
    const childCard = createCardElement({
      id: 'fokera-1',
      x: 150,
      y: 160,
      parentId: 'bubble-1',
      title: 'Architecture Note',
    });

    const store = new SceneStore([bubble, childCard]);
    expect(store.getState().visibleElements).toHaveLength(2);

    store.moveElements(['bubble-1'], { x: 50, y: -20 });
    expect(store.getState().elements.get('bubble-1')?.x).toBe(150);
    expect(store.getState().elements.get('fokera-1')?.x).toBe(200);
    expect(store.getState().elements.get('fokera-1')?.y).toBe(140);
    expect(store.getState().canUndo).toBe(true);

    store.stepHistory('undo');
    expect(store.getState().elements.get('bubble-1')?.x).toBe(100);
    expect(store.getState().elements.get('fokera-1')?.x).toBe(150);
    expect(store.getState().canRedo).toBe(true);

    store.stepHistory('redo');
    expect(store.getState().elements.get('bubble-1')?.x).toBe(150);
    expect(store.getState().elements.get('fokera-1')?.x).toBe(200);
  });

  it('should collapse and expand a parent bubble while preserving expandedSize and moving hidden descendants', () => {
    const bubble = createContainerElement({
      id: 'bubble-main',
      x: 50,
      y: 50,
      width: 700,
      height: 500,
    });
    const subBubble = createContainerElement({
      id: 'bubble-sub',
      x: 100,
      y: 100,
      width: 350,
      height: 250,
      parentId: 'bubble-main',
    });
    const fokera = createCardElement({
      id: 'fokera-deep',
      x: 120,
      y: 120,
      parentId: 'bubble-sub',
    });

    const store = new SceneStore([bubble, subBubble, fokera]);
    expect(store.getState().visibleElements).toHaveLength(3);

    const toggled = store.toggleContainerCollapse('bubble-main');
    expect(toggled).toBe(true);

    const collapsedState = store.getState();
    expect(collapsedState.visibleElements.map((e) => e.id)).toEqual(['bubble-main']);
    const collapsedBubble = collapsedState.elements.get('bubble-main') as ContainerElement;
    expect(collapsedBubble.collapsed).toBe(true);
    expect(collapsedBubble.width).toBe(COMPACT_CONTAINER_SIZE.width);
    expect(collapsedBubble.expandedSize).toEqual({ width: 700, height: 500 });

    store.moveElements(['bubble-main'], { x: 100, y: 200 });
    expect(store.getState().elements.get('fokera-deep')?.x).toBe(220);
    expect(store.getState().elements.get('fokera-deep')?.y).toBe(320);

    store.toggleContainerCollapse('bubble-main');
    const expandedState = store.getState();
    expect(expandedState.visibleElements).toHaveLength(3);
    const restoredBubble = expandedState.elements.get('bubble-main') as ContainerElement;
    expect(restoredBubble.collapsed).toBe(false);
    expect(restoredBubble.width).toBe(700);
    expect(restoredBubble.height).toBe(500);
  });

  it('should reconcile remote elements using LWW (version, versionNonce) without polluting local undo history', () => {
    const localCard = {
      ...createCardElement({ id: 'card-sync', x: 10, y: 10, title: 'Local v2' }),
      version: 2,
      versionNonce: 500,
    };
    const store = new SceneStore([localCard]);

    const staleRemote = { ...localCard, title: 'Stale v1', version: 1, versionNonce: 100 };
    const losingTieRemote = { ...localCard, title: 'Tie loser', version: 2, versionNonce: 900 };
    const winningTieRemote = { ...localCard, title: 'Tie winner', version: 2, versionNonce: 200 };

    expect(store.applyRemoteElements([staleRemote]).accepted).toHaveLength(0);
    expect(store.applyRemoteElements([losingTieRemote]).accepted).toHaveLength(0);

    const acceptedResult = store.applyRemoteElements([winningTieRemote]);
    expect(acceptedResult.accepted).toHaveLength(1);
    expect(store.getState().elements.get('card-sync')).toMatchObject({
      title: 'Tie winner',
    });
    expect(store.getState().canUndo).toBe(false);
  });

  it('should tombstone deleted subtrees, update selection/camera, and compute reparent ops', () => {
    const bubble = createContainerElement({ id: 'b-del', x: 0, y: 0 });
    const card = createCardElement({ id: 'c-del', x: 20, y: 20, parentId: 'b-del' });
    const store = new SceneStore();
    store.upsertElements([bubble, card]);
    store.setSelection(['b-del', 'c-del']);
    store.setCamera({ scrollX: 40, scrollY: 60, zoom: 1.5 });
    expect(store.getState().camera.zoom).toBe(1.5);

    const reparentOp = computeReparentOp(store.getState().elements, 'c-del', null);
    expect(reparentOp?.after.parentId).toBeNull();

    store.deleteElements(['b-del']);
    expect(store.getState().visibleElements).toHaveLength(0);
    expect(store.getState().selectedIds.size).toBe(0);
    const deletedSnapshot = store.getState().elements.get('b-del')!;
    expect(deletedSnapshot.isDeleted).toBe(true);
    expect(deletedSnapshot.version).toBe(2);

    store.stepHistory('undo');
    expect(store.getState().visibleElements).toHaveLength(2);
    const restoredBubble = store.getState().elements.get('b-del')!;
    expect(restoredBubble.isDeleted).toBe(false);
    expect(restoredBubble.version).toBeGreaterThan(deletedSnapshot.version);

    // If the server responds with the older deleted state (version 2), reconciliation must reject it
    const reconcileRes = store.applyRemoteElements([deletedSnapshot]);
    expect(reconcileRes.accepted).toHaveLength(0);
    expect(store.getState().visibleElements).toHaveLength(2);
  });

  it('should coalesce a multi-step drag gesture into a single undo entry when beforeMap is provided on pointer-up', () => {
    const card = createCardElement({ id: 'card-drag', x: 100, y: 100 });
    const store = new SceneStore([card]);
    const initialSnapshot = store.getState().elements;

    // Simulate 10 pointermove frames without recording intermediate history
    for (let i = 0; i < 10; i += 1) {
      store.moveElements(['card-drag'], { x: 15, y: 10 }, { recordHistory: false });
    }
    expect(store.getState().elements.get('card-drag')?.x).toBe(250);
    expect(store.getState().elements.get('card-drag')?.y).toBe(200);
    expect(store.getState().canUndo).toBe(false);

    // Finalize drag on pointerup with beforeMap
    store.moveElements(['card-drag'], { x: 0, y: 0 }, {
      adoptContainers: true,
      recordHistory: true,
      beforeMap: initialSnapshot,
    });
    expect(store.getState().canUndo).toBe(true);

    // A single undo reverts all 10 movement steps back to (100, 100)
    store.stepHistory('undo');
    expect(store.getState().elements.get('card-drag')?.x).toBe(100);
    expect(store.getState().elements.get('card-drag')?.y).toBe(100);
    expect(store.getState().canUndo).toBe(false);
  });

  it('should compute z-order layer operations (front, back, forward, backward), dasharrays, and grid snapping', () => {
    const c1 = createCardElement({ id: 'c1', x: 0, y: 0, index: 'a0' });
    const c2 = createCardElement({ id: 'c2', x: 0, y: 0, index: 'a1' });
    const c3 = createCardElement({ id: 'c3', x: 0, y: 0, index: 'a2' });
    const store = new SceneStore([c1, c2, c3]);

    // Bring c1 to front -> order becomes c2, c3, c1
    const frontOps = computeLayerOrderOps(store.getState().elements, ['c1'], 'front');
    store.upsertElements(frontOps.map((o) => o.after));
    expect(store.getState().visibleElements.map((e) => e.id)).toEqual(['c2', 'c3', 'c1']);

    // Send c1 backward one step -> order becomes c2, c1, c3
    const backStepOps = computeLayerOrderOps(store.getState().elements, ['c1'], 'backward');
    store.upsertElements(backStepOps.map((o) => o.after));
    expect(store.getState().visibleElements.map((e) => e.id)).toEqual(['c2', 'c1', 'c3']);

    // Send c3 to back -> order becomes c3, c2, c1
    const backOps = computeLayerOrderOps(store.getState().elements, ['c3'], 'back');
    store.upsertElements(backOps.map((o) => o.after));
    expect(store.getState().visibleElements.map((e) => e.id)).toEqual(['c3', 'c2', 'c1']);

    // Bring c3 forward one step -> order becomes c2, c3, c1
    const forwardOps = computeLayerOrderOps(store.getState().elements, ['c3'], 'forward');
    store.upsertElements(forwardOps.map((o) => o.after));
    expect(store.getState().visibleElements.map((e) => e.id)).toEqual(['c2', 'c3', 'c1']);

    expect(getStrokeDasharray('solid', 2)).toBeUndefined();
    expect(getStrokeDasharray('dashed', 2)).toBe('11 7');
    expect(getStrokeDasharray('dotted', 2)).toBe('2 8');
    expect(snapPointToGrid({ x: 33, y: 47 }, 20)).toEqual({ x: 40, y: 40 });
  });

  it('should deterministically assign collaborator colors and prune stale collaborators', () => {
    const colorA = getCollaboratorColor('user-alpha');
    const colorB = getCollaboratorColor('user-beta');
    expect(COLLABORATOR_COLORS).toContain(colorA);
    expect(COLLABORATOR_COLORS).toContain(colorB);
    expect(getCollaboratorColor('user-alpha')).toBe(colorA);

    const now = 100_000;
    const map = new Map<string, CollaboratorPresence>([
      [
        'user-fresh',
        {
          userId: 'user-fresh',
          name: 'Alice',
          color: colorA,
          cursor: { x: 120, y: 240 },
          selectedIds: ['c1'],
          updatedAt: now - 5_000,
        },
      ],
      [
        'user-stale',
        {
          userId: 'user-stale',
          name: 'Bob',
          color: colorB,
          cursor: { x: 10, y: 20 },
          selectedIds: [],
          updatedAt: now - 45_000,
        },
      ],
    ]);

    const pruned = pruneStaleCollaborators(map, now, 30_000);
    expect(pruned.has('user-fresh')).toBe(true);
    expect(pruned.has('user-stale')).toBe(false);
  });

  it('coalesces initial auto-edit typing into element creation and records single undo for edits', () => {
    const store = new SceneStore([]);
    const created = createCardElement({ id: 'card-new', x: 20, y: 30, title: 'New' });
    store.upsertElements([created], { label: 'Create Fokera' });
    expect(store.getState().canUndo).toBe(true);

    // Live keystrokes do not push history entries
    store.upsertElements([{ ...created, title: 'H' }], { recordHistory: false });
    store.upsertElements([{ ...created, title: 'Hello' }], { recordHistory: false });
    expect(store.getState().canUndo).toBe(true);

    // Finalizing auto-edit merges into creation batch
    const finalCreated = store.getState().elements.get('card-new')!;
    store.upsertElements([finalCreated], {
      recordHistory: true,
      label: 'Edit Fokera',
      beforeMap: new Map([['card-new', created]]),
      coalesceCreationId: 'card-new',
    });
    expect(store.getState().canUndo).toBe(true);

    // A single undo removes the entire newly-created element
    store.stepHistory('undo');
    expect(store.getState().elements.get('card-new')?.isDeleted).toBe(true);
    expect(store.getState().canUndo).toBe(false);

    // Redo restores the element with its finalized title
    store.stepHistory('redo');
    expect(store.getState().elements.get('card-new')?.title).toBe('Hello');

    // Editing an existing element creates one undo batch restoring pre-edit snapshot
    const beforeEdit = store.getState().elements.get('card-new')!;
    store.upsertElements([{ ...beforeEdit, title: 'Hello World' }], { recordHistory: false });
    const afterEdit = store.getState().elements.get('card-new')!;
    store.upsertElements([afterEdit], {
      recordHistory: true,
      label: 'Edit Fokera',
      beforeMap: new Map([['card-new', beforeEdit]]),
    });
    expect(store.getState().canUndo).toBe(true);

    store.stepHistory('undo');
    expect(store.getState().elements.get('card-new')?.title).toBe('Hello');
    expect(store.getState().canUndo).toBe(true);

    // Second undo removes the creation batch
    store.stepHistory('undo');
    expect(store.getState().elements.get('card-new')?.isDeleted).toBe(true);
    expect(store.getState().canUndo).toBe(false);
  });

  it('defers remote updates during active local drag and merges non-conflicting edits on release', () => {
    const initial = {
      ...createCardElement({ id: 'drag-merge', x: 100, y: 100, title: 'Start' }),
      version: 1,
      versionNonce: 10,
      fieldClocks: { geom: 1000, text: 1000, style: 1000, layout: 1000 },
    };
    const store = new SceneStore([initial]);

    // Begin drag (local interaction bucket 'gesture')
    store.setLocalInteraction('gesture', ['drag-merge']);
    store.moveElements(['drag-merge'], { x: 40, y: 20 }, { recordHistory: false, bumpVersion: false });
    expect(store.getState().elements.get('drag-merge')?.x).toBe(140);
    // Version must not inflate during pointermove frames
    expect(store.getState().elements.get('drag-merge')?.version).toBe(1);

    // Remote user renames the same card while we are dragging
    const remoteRename = {
      ...initial,
      title: 'Renamed remotely',
      version: 2,
      versionNonce: 20,
      fieldClocks: { geom: 1000, text: 5000, style: 1000, layout: 1000 },
    };
    const midDragRes = store.applyRemoteElements([remoteRename]);
    expect(midDragRes.accepted).toHaveLength(0);
    expect(store.getState().elements.get('drag-merge')).toMatchObject({
      x: 140,
      y: 120,
      title: 'Start',
    });

    // Finalize drag on pointerUp -> bumps version once by +1
    store.moveElements(['drag-merge'], { x: 0, y: 0 }, {
      adoptContainers: true,
      recordHistory: true,
      beforeMap: new Map([['drag-merge', initial]]),
      bumpVersion: true,
    });
    expect(store.getState().elements.get('drag-merge')?.version).toBe(2);

    // Release gesture bucket -> deferred remote rename merges with local drag position!
    const flushed = store.setLocalInteraction('gesture', []);
    expect(flushed.merged).toHaveLength(1);
    expect(store.getState().elements.get('drag-merge')).toMatchObject({
      x: 140,
      y: 120,
      title: 'Renamed remotely',
      version: 3,
    });
  });
});

