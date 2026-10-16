import {
  bumpElementVersion,
  createArrowElement,
  createCardElement,
  createContainerElement,
  createDrawElement,
  createLineElement,
  createShapeElement,
  createTextElement,
  findContainingContainer,
  getElementBounds,
  isPointInBounds,
  type ArrowElement,
  type CanvasElement,
  type Point,
  type SceneStore,
  type SceneStoreState,
  type ToolType,
} from '@logyx/canvas-core';

export type ActiveSession =
  | { readonly mode: 'pan'; readonly startScreen: Point }
  | {
      readonly mode: 'move';
      readonly lastWorld: Point;
      readonly targetIds: readonly string[];
      readonly moved: boolean;
    }
  | {
      readonly mode: 'curve';
      readonly arrow: ArrowElement;
      readonly chordMidpoint: Point;
    }
  | {
      readonly mode: 'create';
      readonly tool: ToolType;
      readonly startWorld: Point;
      readonly currentWorld: Point;
      readonly freehandPoints: readonly Point[];
      readonly startTarget: CanvasElement | null;
      readonly hoveredTargetId: string | null;
    };

export function findHitElementAtPoint(
  visibleElements: readonly CanvasElement[],
  worldPoint: Point,
  excludeId?: string,
): CanvasElement | null {
  for (let i = visibleElements.length - 1; i >= 0; i -= 1) {
    const el = visibleElements[i]!;
    if (el.id === excludeId) continue;
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'draw') continue;
    const bounds = getElementBounds(el);
    if (isPointInBounds(worldPoint, bounds, el.angle, 6)) {
      return el;
    }
  }
  return null;
}

function buildLinearElementFromDrag(
  tool: 'draw' | 'arrow' | 'line',
  startWorld: Point,
  endWorld: Point,
  freehandPoints: readonly Point[],
  startTarget: CanvasElement | null,
  endTarget: CanvasElement | null,
): CanvasElement {
  if (tool === 'draw') {
    const pts = freehandPoints.length > 1 ? freehandPoints : [startWorld, endWorld];
    const origin = pts[0] ?? startWorld;
    return createDrawElement({
      x: origin.x,
      y: origin.y,
      points: pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })),
    });
  }
  const points = [
    { x: 0, y: 0 },
    { x: endWorld.x - startWorld.x, y: endWorld.y - startWorld.y },
  ];
  if (tool === 'arrow') {
    return createArrowElement({
      x: startWorld.x,
      y: startWorld.y,
      points,
      startBinding: startTarget ? { elementId: startTarget.id, focus: 0, gap: 4 } : null,
      endBinding: endTarget ? { elementId: endTarget.id, focus: 0, gap: 4 } : null,
    });
  }
  return createLineElement({ x: startWorld.x, y: startWorld.y, points });
}

export function buildCreatedElementFromDrag(
  tool: ToolType,
  startWorld: Point,
  endWorld: Point,
  freehandPoints: readonly Point[],
  startTarget: CanvasElement | null,
  endTarget: CanvasElement | null,
): CanvasElement | null {
  if (tool === 'draw' || tool === 'arrow' || tool === 'line') {
    return buildLinearElementFromDrag(
      tool,
      startWorld,
      endWorld,
      freehandPoints,
      startTarget,
      endTarget,
    );
  }
  const x = Math.min(startWorld.x, endWorld.x);
  const y = Math.min(startWorld.y, endWorld.y);
  const rawW = Math.abs(endWorld.x - startWorld.x);
  const rawH = Math.abs(endWorld.y - startWorld.y);

  if (tool === 'text') return createTextElement({ x, y, text: 'Hand-drawn note' });
  if (tool === 'card') {
    return createCardElement({
      x,
      y,
      width: rawW > 40 ? rawW : 280,
      height: rawH > 40 ? rawH : 180,
      title: 'Fokera Idea',
      text: 'Double-click to edit...',
    });
  }
  if (tool === 'container') {
    return createContainerElement({
      x,
      y,
      width: rawW > 80 ? rawW : 520,
      height: rawH > 80 ? rawH : 360,
      label: 'Thought Bubble',
    });
  }
  if (tool === 'rect' || tool === 'diamond' || tool === 'ellipse') {
    return createShapeElement(tool, {
      x,
      y,
      width: rawW > 24 ? rawW : 160,
      height: rawH > 24 ? rawH : 110,
      label: tool === 'diamond' ? 'Decision' : '',
    });
  }
  return null;
}

export function stepActiveSessionMove(
  session: ActiveSession,
  screenPt: Point,
  worldPt: Point,
  store: SceneStore,
  state: SceneStoreState,
): ActiveSession {
  if (session.mode === 'pan') {
    store.setCamera({
      ...state.camera,
      scrollX: state.camera.scrollX + (screenPt.x - session.startScreen.x),
      scrollY: state.camera.scrollY + (screenPt.y - session.startScreen.y),
    });
    return { mode: 'pan', startScreen: screenPt };
  }
  if (session.mode === 'move') {
    const delta = {
      x: Math.round(worldPt.x - session.lastWorld.x),
      y: Math.round(worldPt.y - session.lastWorld.y),
    };
    if (delta.x !== 0 || delta.y !== 0) {
      store.moveElements(session.targetIds, delta);
      return { ...session, lastWorld: worldPt, moved: true };
    }
    return session;
  }
  if (session.mode === 'curve') {
    const offset: Point = {
      x: Math.round(worldPt.x - session.chordMidpoint.x),
      y: Math.round(worldPt.y - session.chordMidpoint.y),
    };
    const updated = bumpElementVersion<ArrowElement>(session.arrow, {
      controlPoint: offset,
      routing: 'curved',
    });
    store.upsertElements([updated], { recordHistory: false });
    return session;
  }
  const hovered =
    session.tool === 'arrow'
      ? findHitElementAtPoint(state.visibleElements, worldPt, session.startTarget?.id)
      : null;
  return {
    ...session,
    currentWorld: worldPt,
    freehandPoints:
      session.tool === 'draw' ? [...session.freehandPoints, worldPt] : session.freehandPoints,
    hoveredTargetId: hovered?.id ?? null,
  };
}

export function finalizeActiveSessionUp(
  session: ActiveSession,
  store: SceneStore,
  state: SceneStoreState,
  toolLocked: boolean,
  onToolChange?: (tool: ToolType) => void,
): void {
  if (session.mode === 'move' && session.moved) {
    store.moveElements(session.targetIds, { x: 0, y: 0 }, { adoptContainers: true });
    return;
  }
  if (session.mode === 'curve') {
    const latest = state.elements.get(session.arrow.id);
    if (latest) store.upsertElements([latest], { recordHistory: true, label: 'Bend arrow curve' });
    return;
  }
  if (session.mode === 'create') {
    const endTarget =
      session.tool === 'arrow'
        ? findHitElementAtPoint(
            state.visibleElements,
            session.currentWorld,
            session.startTarget?.id,
          )
        : null;
    const created = buildCreatedElementFromDrag(
      session.tool,
      session.startWorld,
      session.currentWorld,
      session.freehandPoints,
      session.startTarget,
      endTarget,
    );
    if (created) {
      const container = findContainingContainer(state.elements, created);
      const withParent = container ? { ...created, parentId: container.id } : created;
      store.upsertElements([withParent], { label: `Create ${created.type}` });
      store.setSelection([withParent.id]);
    }
    if (!toolLocked) onToolChange?.('select');
  }
}
