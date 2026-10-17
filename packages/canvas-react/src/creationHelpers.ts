import {
  bumpElementVersion, computeRelatedResizeElements, createArrowElement, createCardElement,
  createContainerElement, createDrawElement, createLineElement,
  createShapeElement, createTextElement, doBoundsIntersect, findContainingContainer,
  getClosestElementSide, getElementBounds, getElementSidePoint, isPointInBounds,
  isShapeSupportingBoundText, snapPointToGrid,
  type AnchorSide, type ArrowElement, type Bounds, type CanvasElement,
  type ElementStyle, type Point, type SceneStore, type SceneStoreState, type ToolType,
} from '@logyx/canvas-core';
import type { ResizeHandle } from './HandDrawnNode.js';

export const ERASER_CURSOR_STYLE =
  'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'22\' height=\'22\' viewBox=\'0 0 24 24\' fill=\'rgba(239,68,68,0.22)\' stroke=\'%23ef4444\' stroke-width=\'2\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'8\'/%3E%3Cpath d=\'m9 9 6 6m0-6-6 6\'/%3E%3C/svg%3E") 11 11, cell';

export const LASER_CURSOR_STYLE =
  'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'24\' height=\'24\' viewBox=\'0 0 24 24\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'8\' fill=\'rgba(255,46,76,0.32)\'/%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'4.5\' fill=\'%23ff2e4c\' stroke=\'%23ffffff\' stroke-width=\'1.5\'/%3E%3C/svg%3E") 12 12, crosshair';

export type ActiveSession =
  | { readonly mode: 'pan'; readonly startScreen: Point }
  | { readonly mode: 'lasso'; readonly startWorld: Point; readonly currentWorld: Point; readonly initialSelectedIds: readonly string[] }
  | { readonly mode: 'erase'; readonly points: readonly Point[] }
  | { readonly mode: 'laser'; readonly points: readonly Point[] }
  | { readonly mode: 'move'; readonly lastWorld: Point; readonly targetIds: readonly string[]; readonly moved: boolean; readonly initialElements: ReadonlyMap<string, CanvasElement> }
  | { readonly mode: 'resize'; readonly handle: ResizeHandle; readonly elementId: string; readonly startWorld: Point; readonly initialElement: CanvasElement; readonly initialElements: ReadonlyMap<string, CanvasElement> }
  | { readonly mode: 'curve'; readonly arrow: ArrowElement; readonly chordMidpoint: Point; readonly initialElements: ReadonlyMap<string, CanvasElement> }
  | { readonly mode: 'arrow-endpoint'; readonly endpoint: 'start' | 'end'; readonly arrow: ArrowElement; readonly fixedOppositePoint: Point; readonly initialElements: ReadonlyMap<string, CanvasElement>; readonly hoveredTargetId: string | null; readonly hoveredTargetSide: AnchorSide | null }
  | { readonly mode: 'create'; readonly tool: ToolType; readonly startWorld: Point; readonly currentWorld: Point; readonly freehandPoints: readonly Point[]; readonly startTarget: CanvasElement | null; readonly startSide: AnchorSide | null; readonly hoveredTargetId: string | null; readonly hoveredTargetSide: AnchorSide | null; readonly defaultStyle?: Partial<ElementStyle> };

export function computeLassoBounds(startWorld: Point, currentWorld: Point): Bounds {
  return {
    x: Math.min(startWorld.x, currentWorld.x),
    y: Math.min(startWorld.y, currentWorld.y),
    width: Math.abs(currentWorld.x - startWorld.x),
    height: Math.abs(currentWorld.y - startWorld.y),
  };
}

export function findHitElementAtPoint(
  visibleElements: readonly CanvasElement[],
  worldPoint: Point,
  excludeId?: string,
): CanvasElement | null {
  for (let i = visibleElements.length - 1; i >= 0; i -= 1) {
    const el = visibleElements[i]!;
    if (el.id === excludeId) continue;
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'draw') continue;
    if (isPointInBounds(worldPoint, getElementBounds(el), el.angle, 14)) return el;
  }
  return null;
}

export function eraseElementsAtWorldPoint(store: SceneStore, visibleElements: readonly CanvasElement[], worldPoint: Point): void {
  const hitIds = visibleElements.filter((el) => !el.locked && isPointInBounds(worldPoint, getElementBounds(el), el.angle, 10)).map((el) => el.id);
  if (hitIds.length > 0) store.deleteElements(hitIds);
}

function buildLinearElementFromDrag(
  tool: 'draw' | 'arrow' | 'line', startWorld: Point, endWorld: Point, freehandPoints: readonly Point[],
  startTarget: CanvasElement | null, startSide: AnchorSide | null, endTarget: CanvasElement | null, endSide: AnchorSide | null, style?: Partial<ElementStyle>,
): CanvasElement {
  if (tool === 'draw') {
    const pts = freehandPoints.length > 1 ? freehandPoints : [startWorld, endWorld];
    const origin = pts[0] ?? startWorld;
    return createDrawElement({ x: origin.x, y: origin.y, points: pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })), style });
  }
  const points = [{ x: 0, y: 0 }, { x: endWorld.x - startWorld.x, y: endWorld.y - startWorld.y }];
  if (tool === 'arrow') {
    return createArrowElement({
      x: startWorld.x, y: startWorld.y, points, style,
      startBinding: startTarget ? { elementId: startTarget.id, focus: 0, gap: 4, side: startSide ?? undefined } : null,
      endBinding: endTarget ? { elementId: endTarget.id, focus: 0, gap: 4, side: endSide ?? undefined } : null,
    });
  }
  return createLineElement({ x: startWorld.x, y: startWorld.y, points, style });
}

export function buildCreatedElementFromDrag(
  session: Extract<ActiveSession, { readonly mode: 'create' }>,
  endTarget: CanvasElement | null,
  endSide: AnchorSide | null,
): CanvasElement | null {
  const { tool, startWorld, currentWorld, freehandPoints, startTarget, startSide, defaultStyle } = session;
  if (tool === 'draw' || tool === 'arrow' || tool === 'line') {
    return buildLinearElementFromDrag(tool, startWorld, currentWorld, freehandPoints, startTarget, startSide, endTarget, endSide, defaultStyle);
  }
  if (tool === 'text' && startTarget && (isShapeSupportingBoundText(startTarget) || startTarget.type === 'text' || startTarget.type === 'card')) {
    return null;
  }
  const x = Math.min(startWorld.x, currentWorld.x);
  const y = Math.min(startWorld.y, currentWorld.y);
  const rawW = Math.abs(currentWorld.x - startWorld.x);
  const rawH = Math.abs(currentWorld.y - startWorld.y);

  if (tool === 'text') return createTextElement({ x, y, text: 'Hand-drawn note', style: defaultStyle });
  if (tool === 'card') {
    return createCardElement({ x, y, width: rawW > 40 ? rawW : 280, height: rawH > 40 ? rawH : 180, title: 'Fokera Idea', text: 'Double-click to edit...', style: defaultStyle });
  }
  if (tool === 'container') {
    return createContainerElement({ x, y, width: rawW > 80 ? rawW : 520, height: rawH > 80 ? rawH : 360, label: 'Thought Bubble', style: defaultStyle });
  }
  if (tool === 'rect' || tool === 'diamond' || tool === 'ellipse') {
    const shapeStyle = tool === 'rect' ? { roundness: 18, ...defaultStyle } : defaultStyle;
    return createShapeElement(tool, { x, y, width: rawW > 24 ? rawW : 160, height: rawH > 24 ? rawH : 110, label: '', style: shapeStyle });
  }
  return null;
}

function computeResizedElement(el: CanvasElement, handle: ResizeHandle, dx: number, dy: number): CanvasElement {
  const minW = 72;
  const minH = 48;
  let { x, y, width, height } = el;
  if (handle === 'se' || handle === 'ne') width = Math.max(minW, el.width + dx);
  if (handle === 'sw' || handle === 'nw') {
    width = Math.max(minW, el.width - dx);
    x = el.x + (el.width - width);
  }
  if (handle === 'se' || handle === 'sw') height = Math.max(minH, el.height + dy);
  if (handle === 'ne' || handle === 'nw') {
    height = Math.max(minH, el.height - dy);
    y = el.y + (el.height - height);
  }
  return bumpElementVersion(el, { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
}

function stepArrowEndpointMove(
  session: Extract<ActiveSession, { readonly mode: 'arrow-endpoint' }>,
  worldPt: Point,
  store: SceneStore,
  state: SceneStoreState,
  snapSize: number,
): ActiveSession {
  const hovered = findHitElementAtPoint(state.visibleElements, worldPt);
  const side = hovered ? getClosestElementSide(hovered, worldPt) : null;
  const freePt = snapSize > 0 ? snapPointToGrid(worldPt, snapSize) : worldPt;
  const snappedPt = hovered && side ? getElementSidePoint(hovered, side, 4) : freePt;
  const startPt = session.endpoint === 'start' ? snappedPt : session.fixedOppositePoint;
  const endPt = session.endpoint === 'end' ? snappedPt : session.fixedOppositePoint;
  const binding = hovered && side ? { elementId: hovered.id, focus: 0, gap: 4, side } : null;
  const updated = bumpElementVersion<ArrowElement>(session.arrow, {
    x: Math.round(startPt.x),
    y: Math.round(startPt.y),
    points: [{ x: 0, y: 0 }, { x: Math.round(endPt.x - startPt.x), y: Math.round(endPt.y - startPt.y) }],
    startBinding: session.endpoint === 'start' ? binding : session.arrow.startBinding,
    endBinding: session.endpoint === 'end' ? binding : session.arrow.endBinding,
  });
  store.upsertElements([updated], { recordHistory: false });
  return { ...session, hoveredTargetId: hovered?.id ?? null, hoveredTargetSide: side };
}

export function stepActiveSessionMove(
  session: ActiveSession,
  screenPt: Point,
  rawWorldPt: Point,
  store: SceneStore,
  state: SceneStoreState,
  snapSize = 0,
): ActiveSession {
  if (session.mode === 'pan') {
    store.setCamera({
      ...state.camera,
      scrollX: state.camera.scrollX + (screenPt.x - session.startScreen.x),
      scrollY: state.camera.scrollY + (screenPt.y - session.startScreen.y),
    });
    return { mode: 'pan', startScreen: screenPt };
  }
  if (session.mode === 'erase') {
    eraseElementsAtWorldPoint(store, state.visibleElements, rawWorldPt);
    return { mode: 'erase', points: [...session.points.slice(-24), rawWorldPt] };
  }
  if (session.mode === 'laser') {
    return { mode: 'laser', points: [...session.points.slice(-36), rawWorldPt] };
  }
  if (session.mode === 'lasso') {
    const lassoBounds = computeLassoBounds(session.startWorld, rawWorldPt);
    const hits = state.visibleElements.filter((el) => doBoundsIntersect(getElementBounds(el), lassoBounds)).map((el) => el.id);
    store.setSelection(Array.from(new Set([...session.initialSelectedIds, ...hits])));
    return { ...session, currentWorld: rawWorldPt };
  }
  const worldPt = snapSize > 0 && !(session.mode === 'create' && session.tool === 'draw') ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;

  if (session.mode === 'move') {
    const delta = { x: Math.round(worldPt.x - session.lastWorld.x), y: Math.round(worldPt.y - session.lastWorld.y) };
    if (delta.x !== 0 || delta.y !== 0) {
      store.moveElements(session.targetIds, delta, { recordHistory: false });
      return { ...session, lastWorld: worldPt, moved: true };
    }
    return session;
  }
  if (session.mode === 'resize') {
    const resized = computeResizedElement(session.initialElement, session.handle, worldPt.x - session.startWorld.x, worldPt.y - session.startWorld.y);
    store.upsertElements(computeRelatedResizeElements(session.initialElement, resized, session.initialElements), { recordHistory: false });
    return session;
  }
  if (session.mode === 'curve') {
    const offset: Point = { x: Math.round(worldPt.x - session.chordMidpoint.x), y: Math.round(worldPt.y - session.chordMidpoint.y) };
    store.upsertElements([bumpElementVersion<ArrowElement>(session.arrow, { controlPoint: offset, routing: 'curved' })], { recordHistory: false });
    return session;
  }
  if (session.mode === 'arrow-endpoint') {
    return stepArrowEndpointMove(session, rawWorldPt, store, state, snapSize);
  }
  const hovered = session.tool === 'arrow' ? findHitElementAtPoint(state.visibleElements, rawWorldPt, session.startTarget?.id) : null;
  const hoveredSide = hovered ? getClosestElementSide(hovered, rawWorldPt) : null;
  const previewEnd = hovered && hoveredSide ? getElementSidePoint(hovered, hoveredSide, 4) : worldPt;
  return {
    ...session,
    currentWorld: previewEnd,
    freehandPoints: session.tool === 'draw' ? [...session.freehandPoints, rawWorldPt] : session.freehandPoints,
    hoveredTargetId: hovered?.id ?? null,
    hoveredTargetSide: hoveredSide,
  };
}

function finalizeCreateSessionUp(
  session: Extract<ActiveSession, { readonly mode: 'create' }>,
  store: SceneStore,
  state: SceneStoreState,
  toolLocked: boolean,
  onToolChange?: (tool: ToolType) => void,
  onStartEdit?: (elementId: string) => void,
): void {
  const target = session.startTarget ? (state.elements.get(session.startTarget.id) ?? session.startTarget) : null;
  if (session.tool === 'text' && target && (isShapeSupportingBoundText(target) || target.type === 'text' || target.type === 'card')) {
    const legacyBound = state.visibleElements.find((el) => el.type === 'text' && el.parentId === target.id);
    if (legacyBound) store.deleteElements([legacyBound.id]);
    if (session.defaultStyle && isShapeSupportingBoundText(target)) {
      const merged = { ...target.style, textAlign: session.defaultStyle.textAlign ?? target.style.textAlign ?? 'center', fontSize: session.defaultStyle.fontSize ?? target.style.fontSize };
      store.upsertElements([bumpElementVersion(target, { style: merged })], { recordHistory: false });
    }
    store.setSelection([target.id]);
    onStartEdit?.(target.id);
  } else {
    const endTarget = session.hoveredTargetId ? (state.elements.get(session.hoveredTargetId) ?? null) : null;
    const created = buildCreatedElementFromDrag(session, endTarget, session.hoveredTargetSide);
    if (created) {
      const container = created.parentId ? null : findContainingContainer(state.elements, created);
      const withParent = container ? { ...created, parentId: container.id } : created;
      store.upsertElements([withParent], { label: `Create ${created.type}` });
      if (session.tool !== 'draw') store.setSelection([withParent.id]);
      if (session.tool === 'text') onStartEdit?.(withParent.id);
    }
  }
  if (!toolLocked && session.tool !== 'draw') onToolChange?.('select');
}

export function finalizeActiveSessionUp(
  session: ActiveSession,
  store: SceneStore,
  state: SceneStoreState,
  toolLocked: boolean,
  onToolChange?: (tool: ToolType) => void,
  onStartEdit?: (elementId: string) => void,
): void {
  if (session.mode === 'lasso' || session.mode === 'pan' || session.mode === 'erase' || session.mode === 'laser') return;
  if (session.mode === 'move' && session.moved) {
    store.moveElements(session.targetIds, { x: 0, y: 0 }, { adoptContainers: true, recordHistory: true, beforeMap: session.initialElements });
    return;
  }
  if (session.mode === 'resize') {
    const latest = state.elements.get(session.elementId);
    if (latest) {
      store.upsertElements(computeRelatedResizeElements(session.initialElement, latest, session.initialElements), {
        recordHistory: true, beforeMap: session.initialElements, label: 'Resize element',
      });
    }
    return;
  }
  if (session.mode === 'curve' || session.mode === 'arrow-endpoint') {
    const latest = state.elements.get(session.arrow.id);
    if (latest) {
      store.upsertElements([latest], {
        recordHistory: true, beforeMap: session.initialElements, label: session.mode === 'curve' ? 'Bend arrow curve' : 'Reconnect arrow',
      });
    }
    return;
  }
  if (session.mode === 'create') {
    finalizeCreateSessionUp(session, store, state, toolLocked, onToolChange, onStartEdit);
  }
}
