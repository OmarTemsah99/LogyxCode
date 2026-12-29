import {
  applyLinearWorldPoints, cullElementsToViewport, getClosestElementSide, HAND_DRAWN_FONT_FAMILY, isShapeSupportingBoundText,
  removeLinearWaypoint, screenToWorld, snapPointToGrid, zoomCameraAtPoint,
  type AnchorSide, type CanvasElement, type CanvasTheme, type CollaboratorPresence,
  type ElementLiveTransform, type ElementStyle, type Point, type PresenceStore, type ReconcileResult, type SceneStore, type Size, type ToolType,
} from '@logyx/canvas-core';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buildCanvasAriaAnnouncement, CanvasContextMenu, useCanvasClipboardShortcuts, type CanvasMenuActionItem } from './CanvasContextMenu.js';
import { CanvasSettingsBar, computeCanvasBackgroundStyle, type GridMode } from './CanvasSettingsBar.js';
import { CollaboratorsOverlay } from './CollaboratorsOverlay.js';
import { type TransformCoords } from './boundArrowsDom.js';
import {
  collectActiveGestureIds, computeLassoBounds, ERASER_CURSOR_STYLE, eraseElementsAtWorldPoint,
  finalizeActiveSessionUp, findHitElementAtPoint, LASER_CURSOR_STYLE, stepActiveSessionMove, type ActiveSession,
} from './creationHelpers.js';
import { HandDrawnLayer, type DraftCreationPreview } from './HandDrawnLayer.js';
import { getPortWorldPoint, HandDrawnNode, type ResizeHandle } from './HandDrawnNode.js';
import { StyleIsland } from './StyleIsland.js';
import { useRemoteTransforms, type CanvasCollabPerfHooks } from './useRemoteTransforms.js';
import { useSceneState } from './useSceneStore.js';

export interface CanvasViewProps {
  readonly store: SceneStore;
  readonly className?: string;
  readonly readOnly?: boolean;
  readonly activeTool?: ToolType;
  readonly onToolChange?: (tool: ToolType) => void;
  readonly toolLocked?: boolean;
  readonly theme?: CanvasTheme;
  readonly defaultTheme?: CanvasTheme;
  readonly onThemeChange?: (theme: CanvasTheme) => void;
  readonly defaultBackgroundColor?: string;
  readonly defaultGridMode?: GridMode;
  readonly defaultSnapToGrid?: boolean;
  readonly contextMenuActions?: readonly CanvasMenuActionItem[];
  readonly collaborators?: readonly CollaboratorPresence[];
  readonly presenceStore?: PresenceStore;
  readonly getRttMs?: () => number | null;
  readonly collabPerfHooks?: CanvasCollabPerfHooks;
  readonly onCursorMove?: (worldPoint: Point | null) => void;
  readonly onCursorChatChange?: (message: string | null) => void;
  readonly cursorChatOpen?: boolean;
  readonly onCursorChatOpenChange?: (open: boolean) => void;
  readonly onLiveTransformsChange?: (
    transforms: readonly ElementLiveTransform[],
    cursor?: Point | null,
  ) => void;
  readonly onLocalInteractionChange?: (active: boolean, flushed?: ReconcileResult) => void;
  readonly localUserColor?: string;
  readonly localUserName?: string;
}

const GRID_SNAP_SIZE = 20;
const DRAG_CHECKPOINT_MS = 500;
const MAX_LIVE_TRANSFORMS = 50;
const CHAT_BUBBLE_WIDTH = 264;
const CHAT_BUBBLE_HEIGHT = 120;
const CHAT_VIEWPORT_MARGIN = 12;

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface ContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly worldPoint: Point;
  readonly targetId: string | null;
}

interface ActiveLocalMove {
  readonly startWorld: Point;
  readonly targetIds: readonly string[];
  readonly movedIds: readonly string[];
  readonly initialElements: ReadonlyMap<string, CanvasElement>;
  readonly baseDomCoords: ReadonlyMap<string, TransformCoords>;
  readonly baseElementById: ReadonlyMap<string, CanvasElement>;
  readonly translatedSvgIds: ReadonlySet<string>;
  dx: number;
  dy: number;
  moved: boolean;
}

function createActiveLocalMove(
  startWorld: Point,
  targetIds: readonly string[],
  elements: ReadonlyMap<string, CanvasElement>,
): ActiveLocalMove {
  const movedIds = collectActiveGestureIds(
    { mode: 'move', lastWorld: startWorld, targetIds, moved: false, initialElements: elements },
    elements,
  );
  const movedIdSet = new Set(movedIds);
  const baseDomCoords = new Map<string, TransformCoords>();
  const baseElementById = new Map<string, CanvasElement>();
  const translatedSvgIds = new Set<string>();

  for (const id of movedIds) {
    const el = elements.get(id);
    if (!el || el.isDeleted) continue;
    baseElementById.set(id, el);
    if (el.type === 'draw' || el.type === 'line') {
      translatedSvgIds.add(id);
    } else if (el.type === 'arrow') {
      const startIn = !el.startBinding?.elementId || movedIdSet.has(el.startBinding.elementId);
      const endIn = !el.endBinding?.elementId || movedIdSet.has(el.endBinding.elementId);
      if (startIn && endIn) {
        translatedSvgIds.add(id);
      }
    } else {
      baseDomCoords.set(id, { x: el.x, y: el.y, width: el.width, height: el.height });
    }
  }

  return {
    startWorld,
    targetIds,
    movedIds,
    initialElements: elements,
    baseDomCoords,
    baseElementById,
    translatedSvgIds,
    dx: 0,
    dy: 0,
    moved: false,
  };
}

function buildShiftedOverrides(
  baseDomCoords: ReadonlyMap<string, TransformCoords>,
  dx: number,
  dy: number,
): Map<string, TransformCoords> {
  const overrides = new Map<string, TransformCoords>();
  for (const [id, coords] of baseDomCoords) {
    overrides.set(id, {
      x: coords.x + dx,
      y: coords.y + dy,
      width: coords.width,
      height: coords.height,
    });
  }
  return overrides;
}

function buildLiveTransformsFromMove(move: ActiveLocalMove): ElementLiveTransform[] {
  const transforms: ElementLiveTransform[] = [];
  for (const id of move.movedIds.slice(0, MAX_LIVE_TRANSFORMS)) {
    const el = move.baseElementById.get(id);
    if (!el || el.isDeleted) continue;
    transforms.push({
      id: el.id,
      x: el.x + move.dx,
      y: el.y + move.dy,
      width: el.width,
      height: el.height,
      angle: el.angle,
    });
  }
  return transforms;
}

function nowDragMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function CanvasView({
  store, className = '', readOnly = false, activeTool = 'select', onToolChange, toolLocked = false,
  theme: controlledTheme, defaultTheme = 'dark', onThemeChange, defaultBackgroundColor,
  defaultGridMode = 'dots', defaultSnapToGrid = false, contextMenuActions, collaborators = [],
  presenceStore, getRttMs, collabPerfHooks, onCursorMove,
  onCursorChatChange, cursorChatOpen: controlledChatOpen, onCursorChatOpenChange,
  onLiveTransformsChange, onLocalInteractionChange,
  localUserColor = '#6155f5', localUserName,
}: CanvasViewProps): React.ReactElement {
  const state = useSceneState(store);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const {
    registerNodeRef,
    registerSelectionRef,
    applyLocalMoveFrame,
    clearLocalMoveFrame,
    effectiveElements,
  } = useRemoteTransforms(
    store,
    state.elements,
    collaborators,
    { presenceStore, svgRef, getRttMs, perfHooks: collabPerfHooks },
  );
  const onLiveTransformsChangeRef = useRef(onLiveTransformsChange);
  onLiveTransformsChangeRef.current = onLiveTransformsChange;
  const onLocalInteractionChangeRef = useRef(onLocalInteractionChange);
  onLocalInteractionChangeRef.current = onLocalInteractionChange;
  const collabPerfHooksRef = useRef(collabPerfHooks);
  collabPerfHooksRef.current = collabPerfHooks;
  const activeMoveRef = useRef<ActiveLocalMove | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const lastPointerIdRef = useRef<number | null>(null);
  const editingIdsRef = useRef<Set<string>>(new Set());
  const activeGestureIdsRef = useRef<string[]>([]);
  const hadLiveTransformsRef = useRef(false);
  const handleNodeEditingChange = useCallback((elementId: string, nodeEditing: boolean): void => {
    const next = editingIdsRef.current;
    if (nodeEditing) {
      next.add(elementId);
    } else {
      next.delete(elementId);
    }
    const flushed = store.setLocalInteraction('text', Array.from(next));
    if (flushed.accepted.length > 0 || (flushed.merged?.length ?? 0) > 0) {
      onLocalInteractionChangeRef.current?.(store.getActiveLocalIds().size > 0, flushed);
    }
  }, [store]);
  const chatTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastScreenPosRef = useRef<Point>({ x: 320, y: 220 });
  const idleChatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinnedChatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCursorChatChangeRef = useRef(onCursorChatChange);
  onCursorChatChangeRef.current = onCursorChatChange;
  const [internalChatOpen, setInternalChatOpen] = useState(false);
  const isChatOpen = controlledChatOpen ?? internalChatOpen;
  const [chatMode, setChatMode] = useState<'typing' | 'pinned'>('typing');
  const [chatText, setChatText] = useState('');
  const [chatAnchorPos, setChatAnchorPos] = useState<Point>({ x: 320, y: 220 });
  const [session, setSession] = useState<ActiveSession | null>(null);
  const finalizedSessionRef = useRef<ActiveSession | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [arrowHover, setArrowHover] = useState<{ readonly elementId: string; readonly side: AnchorSide } | null>(null);
  const [textHoverId, setTextHoverId] = useState<string | null>(null);
  const [activeStyle, setActiveStyle] = useState<Partial<ElementStyle>>({});
  const [internalTheme, setInternalTheme] = useState<CanvasTheme>(defaultTheme);
  const activeTheme = controlledTheme ?? internalTheme;
  const [backgroundColor, setBackgroundColor] = useState<string>(defaultBackgroundColor ?? (activeTheme === 'dark' ? '#141418' : '#f4f4f7'));
  const [gridMode, setGridMode] = useState<GridMode>(defaultGridMode);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(defaultSnapToGrid);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const getViewport = useCallback((): Size => ({
    width: surfaceRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280),
    height: surfaceRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 800),
  }), []);
  const clearChatTimers = useCallback((): void => {
    if (idleChatTimerRef.current !== null) {
      clearTimeout(idleChatTimerRef.current);
      idleChatTimerRef.current = null;
    }
    if (pinnedChatTimerRef.current !== null) {
      clearTimeout(pinnedChatTimerRef.current);
      pinnedChatTimerRef.current = null;
    }
  }, []);

  const setChatOpen = useCallback((open: boolean): void => {
    if (controlledChatOpen === undefined) {
      setInternalChatOpen(open);
    }
    onCursorChatOpenChange?.(open);
  }, [controlledChatOpen, onCursorChatOpenChange]);

  const closeCursorChat = useCallback((broadcastClear = true): void => {
    clearChatTimers();
    setChatText('');
    setChatMode('typing');
    setChatOpen(false);
    if (broadcastClear) {
      onCursorChatChangeRef.current?.(null);
    }
  }, [clearChatTimers, setChatOpen]);

  const openCursorChat = useCallback((): void => {
    clearChatTimers();
    setChatAnchorPos(lastScreenPosRef.current);
    setChatMode('typing');
    setChatOpen(true);
    idleChatTimerRef.current = setTimeout(() => {
      closeCursorChat(true);
    }, 5_000);
  }, [clearChatTimers, closeCursorChat, setChatOpen]);

  useIsomorphicLayoutEffect(() => {
    if (!isChatOpen || chatMode !== 'typing') return;
    const el = chatTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(20, el.scrollHeight)}px`;
  }, [isChatOpen, chatMode, chatText]);

  useEffect(() => {
    if (isChatOpen && chatMode === 'typing') {
      setChatAnchorPos(lastScreenPosRef.current);
      clearChatTimers();
      idleChatTimerRef.current = setTimeout(() => {
        closeCursorChat(true);
      }, 5_000);
    }
    if (!isChatOpen) {
      clearChatTimers();
    }
  }, [isChatOpen, chatMode, clearChatTimers, closeCursorChat]);

  useEffect(() => {
    if (readOnly || !onCursorChatChange) return undefined;
    const handleSlashKey = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      openCursorChat();
    };
    window.addEventListener('keydown', handleSlashKey);
    return () => window.removeEventListener('keydown', handleSlashKey);
  }, [readOnly, onCursorChatChange, openCursorChat]);

  useEffect(() => {
    return () => {
      clearChatTimers();
      onCursorChatChangeRef.current?.(null);
    };
  }, [clearChatTimers]);

  const handleEscape = useCallback((): void => {
    if (isChatOpen) {
      closeCursorChat(true);
      return;
    }
    setContextMenu(null);
    if (activeMoveRef.current) {
      const move = activeMoveRef.current;
      activeMoveRef.current = null;
      clearLocalMoveFrame(move.translatedSvgIds, move.baseDomCoords);
    }
    setSession(null);
    if (hadLiveTransformsRef.current) {
      hadLiveTransformsRef.current = false;
      onLiveTransformsChangeRef.current?.([]);
    }
    const flushed = store.setLocalInteraction('gesture', []);
    activeGestureIdsRef.current = [];
    onLocalInteractionChangeRef.current?.(false, flushed);
    setEditingId(null);
    setArrowHover(null);
    setTextHoverId(null);
    onToolChange?.('select');
  }, [clearLocalMoveFrame, isChatOpen, closeCursorChat, onToolChange, store]);
  const { clipboard, spacePressed, copySelection, pasteClipboard } = useCanvasClipboardShortcuts(store, readOnly, handleEscape, getViewport, setEditingId);
  const handleThemeChange = (nextTheme: CanvasTheme): void => { setInternalTheme(nextTheme); onThemeChange?.(nextTheme); };
  const snapSize = snapToGrid ? GRID_SNAP_SIZE : 0;

  const getLocalScreenPoint = useCallback((e: React.PointerEvent | React.WheelEvent | React.MouseEvent): Point => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    const cx = Number.isFinite(e.clientX) ? e.clientX : 0;
    const cy = Number.isFinite(e.clientY) ? e.clientY : 0;
    return { x: cx - (rect?.left ?? 0), y: cy - (rect?.top ?? 0) };
  }, []);

  const startCreationSession = (tool: ToolType, rawWorldPt: Point, sourceEl?: CanvasElement, explicitSide?: AnchorSide): void => {
    const worldPt = snapSize > 0 && tool !== 'draw' ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;
    const rawTarget = sourceEl ?? findHitElementAtPoint(state.visibleElements, rawWorldPt);
    const startTarget = rawTarget?.type === 'text' && rawTarget.parentId ? (state.elements.get(rawTarget.parentId) ?? rawTarget) : rawTarget;
    const startSide = explicitSide ?? (startTarget && tool === 'arrow' ? getClosestElementSide(startTarget, rawWorldPt) : null);
    const startWorld = startTarget && startSide && tool === 'arrow' ? getPortWorldPoint(startTarget, startSide) : worldPt;
    setArrowHover(null); setTextHoverId(null);
    setSession({
      mode: 'create', tool, startWorld, currentWorld: startWorld, freehandPoints: [rawWorldPt],
      startTarget, startSide, hoveredTargetId: null, hoveredTargetSide: null, defaultStyle: activeStyle,
    });
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    lastPointerIdRef.current = e.pointerId;
    setContextMenu(null); setEditingId(null);
    if (e.button === 2) return;
    const screenPt = getLocalScreenPoint(e);
    if (spacePressed || e.button === 1 || activeTool === 'hand') { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    if (activeTool === 'laser') return;
    const worldPt = screenToWorld(screenPt, state.camera);
    if (activeTool === 'eraser' && !readOnly) {
      eraseElementsAtWorldPoint(store, state.visibleElements, worldPt); setSession({ mode: 'erase', points: [worldPt] }); return;
    }
    if ((activeTool === 'select' || activeTool === 'lasso') && !readOnly && e.button === 0) {
      const initialSelectedIds = e.shiftKey ? Array.from(state.selectedIds) : [];
      if (!e.shiftKey) store.setSelection([]);
      setSession({ mode: 'lasso', startWorld: worldPt, currentWorld: worldPt, initialSelectedIds }); return;
    }
    if (activeTool !== 'select' && !readOnly) { startCreationSession(activeTool, worldPt); return; }
    store.setSelection([]); setSession({ mode: 'pan', startScreen: screenPt });
  };

  const startGestureSession = useCallback(
    (nextSession: ActiveSession): void => {
      if (nextSession.mode !== 'move') {
        activeMoveRef.current = null;
      }
      const ids = collectActiveGestureIds(nextSession, store.getState().elements);
      activeGestureIdsRef.current = ids;
      store.setLocalInteraction('gesture', ids);
      if (ids.length > 0) {
        onLocalInteractionChangeRef.current?.(true);
      }
      if (lastPointerIdRef.current !== null) {
        try {
          surfaceRef.current?.setPointerCapture?.(lastPointerIdRef.current);
        } catch {
          // Synthetic/non-capturable pointer events may throw NotFoundError.
        }
      }
      setSession(nextSession);
    },
    [store],
  );

  const beginSelectOrMove = (e: React.PointerEvent, element: CanvasElement, screenPt: Point, rawWorldPt: Point): void => {
    const nextSelected = e.shiftKey
      ? Array.from(new Set([...state.selectedIds, element.id]))
      : state.selectedIds.has(element.id) ? Array.from(state.selectedIds) : [element.id];
    store.setSelection(nextSelected);
    if (readOnly || element.locked || activeTool === 'hand' || spacePressed) { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    const worldPt = snapSize > 0 ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;
    const latestElements = store.getState().elements;
    const moveIds = Array.from(new Set(nextSelected.map((id) => {
      const item = latestElements.get(id);
      return item?.type === 'text' && item.parentId ? item.parentId : id;
    })));
    activeMoveRef.current = createActiveLocalMove(worldPt, moveIds, latestElements);
    startGestureSession({ mode: 'move', lastWorld: worldPt, targetIds: moveIds, moved: false, initialElements: latestElements });
  };

  const handleElementPointerDownImpl = (e: React.PointerEvent<HTMLDivElement>, element: CanvasElement): void => {
    e.stopPropagation();
    lastPointerIdRef.current = e.pointerId;
    setContextMenu(null);
    if (e.button === 2) return;
    const screenPt = getLocalScreenPoint(e);
    if (spacePressed || e.button === 1 || activeTool === 'hand') { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    if (activeTool === 'laser') return;
    const worldPt = screenToWorld(screenPt, state.camera);
    if (!readOnly && activeTool === 'lasso') {
      setSession({ mode: 'lasso', startWorld: worldPt, currentWorld: worldPt, initialSelectedIds: e.shiftKey ? Array.from(state.selectedIds) : [] }); return;
    }
    if (!readOnly && activeTool === 'eraser') { store.deleteElements([element.id]); setSession({ mode: 'erase', points: [worldPt] }); return; }
    if (!readOnly && (activeTool === 'arrow' || activeTool === 'text')) { startCreationSession(activeTool, worldPt, element); return; }
    if (!readOnly && activeTool !== 'select') { startCreationSession(activeTool, worldPt); return; }
    beginSelectOrMove(e, element, screenPt, worldPt);
  };

  const handleElementPointerDownRef = useRef(handleElementPointerDownImpl);
  handleElementPointerDownRef.current = handleElementPointerDownImpl;
  const handleElementPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, element: CanvasElement): void => {
      handleElementPointerDownRef.current(e, element);
    },
    [],
  );

  const handleStartResizeImpl = (e: React.PointerEvent<HTMLButtonElement>, element: CanvasElement, handle: ResizeHandle): void => {
    e.stopPropagation();
    lastPointerIdRef.current = e.pointerId;
    const rawPt = screenToWorld(getLocalScreenPoint(e), state.camera);
    startGestureSession({ mode: 'resize', handle, elementId: element.id, startWorld: snapSize > 0 ? snapPointToGrid(rawPt, snapSize) : rawPt, initialElement: element, initialElements: state.elements });
  };

  const handleStartResizeRef = useRef(handleStartResizeImpl);
  handleStartResizeRef.current = handleStartResizeImpl;
  const handleStartResize = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, element: CanvasElement, handle: ResizeHandle): void => {
      handleStartResizeRef.current(e, element, handle);
    },
    [],
  );

  const handleEditDone = useCallback((): void => {
    setEditingId(null);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const screenPt = getLocalScreenPoint(e), worldPt = screenToWorld(screenPt, state.camera);
    lastScreenPosRef.current = screenPt;
    if (isChatOpen) {
      setChatAnchorPos(screenPt);
    }
    if (!session) {
      onCursorMove?.(worldPt);
      if (activeTool === 'arrow' && !readOnly) {
        const hit = findHitElementAtPoint(state.visibleElements, worldPt);
        setArrowHover(hit ? { elementId: hit.id, side: getClosestElementSide(hit, worldPt) } : null);
      } else if (activeTool === 'text' && !readOnly) {
        const hit = findHitElementAtPoint(state.visibleElements, worldPt);
        const shapeHit = hit?.type === 'text' && hit.parentId ? state.elements.get(hit.parentId) : hit;
        setTextHoverId(shapeHit && isShapeSupportingBoundText(shapeHit) ? shapeHit.id : null);
      } else {
        if (arrowHover) setArrowHover(null); if (textHoverId) setTextHoverId(null);
      }
      return;
    }
    if (session.mode === 'move' && activeMoveRef.current) {
      const t0 = nowDragMs();
      const move = activeMoveRef.current;
      const snappedWorld = snapSize > 0 ? snapPointToGrid(worldPt, snapSize) : worldPt;
      const dx = Math.round(snappedWorld.x - move.startWorld.x);
      const dy = Math.round(snappedWorld.y - move.startWorld.y);
      if (dx !== move.dx || dy !== move.dy) {
        move.dx = dx;
        move.dy = dy;
        move.moved = true;
        applyLocalMoveFrame(
          buildShiftedOverrides(move.baseDomCoords, dx, dy),
          move.translatedSvgIds,
          dx,
          dy,
        );
      }
      const emitLive = onLiveTransformsChangeRef.current;
      const transforms = move.moved && emitLive ? buildLiveTransformsFromMove(move) : [];
      if (transforms.length > 0 && emitLive) {
        hadLiveTransformsRef.current = true;
        emitLive(transforms, worldPt);
      } else {
        onCursorMove?.(worldPt);
      }
      collabPerfHooksRef.current?.onDragFrame?.(nowDragMs() - t0, move.movedIds.length);
      return;
    }
    const nextSession = stepActiveSessionMove(session, screenPt, worldPt, store, state, snapSize);
    setSession(nextSession);
    if (nextSession.mode === 'resize') {
      const latestMap = store.getState().elements;
      const gestureIds = collectActiveGestureIds(nextSession, latestMap);
      const emitLive = onLiveTransformsChangeRef.current;
      if (gestureIds.length > 0 && emitLive) {
        const transforms: ElementLiveTransform[] = [];
        for (const id of gestureIds.slice(0, MAX_LIVE_TRANSFORMS)) {
          const el = latestMap.get(id);
          if (!el || el.isDeleted) continue;
          transforms.push({
            id: el.id,
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            angle: el.angle,
          });
        }
        if (transforms.length > 0) {
          hadLiveTransformsRef.current = true;
          emitLive(transforms, worldPt);
          return;
        }
      }
    }
    onCursorMove?.(worldPt);
  };

  const handlePointerUp = (): void => {
    if (!session || finalizedSessionRef.current === session) return;
    finalizedSessionRef.current = session;
    if (lastPointerIdRef.current !== null) {
      try {
        if (surfaceRef.current?.hasPointerCapture?.(lastPointerIdRef.current)) {
          surfaceRef.current.releasePointerCapture(lastPointerIdRef.current);
        }
      } catch {
        // Ignore release errors for synthetic pointer events.
      }
      lastPointerIdRef.current = null;
    }
    const activeMove = activeMoveRef.current;
    activeMoveRef.current = null;
    if (session.mode === 'move' && activeMove) {
      clearLocalMoveFrame(activeMove.translatedSvgIds);
      if (activeMove.moved && (activeMove.dx !== 0 || activeMove.dy !== 0)) {
        store.moveElements(
          activeMove.targetIds,
          { x: activeMove.dx, y: activeMove.dy },
          {
            adoptContainers: true,
            recordHistory: true,
            beforeMap: activeMove.initialElements,
            bumpVersion: true,
          },
        );
      }
    } else {
      finalizeActiveSessionUp(session, store, store.getState(), toolLocked, onToolChange, setEditingId);
    }
    setSession(null);
    const flushed = store.setLocalInteraction('gesture', []);
    activeGestureIdsRef.current = [];
    onLocalInteractionChangeRef.current?.(false, flushed);
    if (hadLiveTransformsRef.current) {
      hadLiveTransformsRef.current = false;
      onLiveTransformsChangeRef.current?.([]);
    }
  };

  const handlePointerUpRef = useRef(handlePointerUp);
  handlePointerUpRef.current = handlePointerUp;

  useEffect(() => {
    if (!session || typeof window === 'undefined') return undefined;
    const cancelOnWindowExit = (): void => {
      handlePointerUpRef.current();
    };
    window.addEventListener('pointerup', cancelOnWindowExit);
    window.addEventListener('pointercancel', cancelOnWindowExit);
    window.addEventListener('blur', cancelOnWindowExit);
    return () => {
      window.removeEventListener('pointerup', cancelOnWindowExit);
      window.removeEventListener('pointercancel', cancelOnWindowExit);
      window.removeEventListener('blur', cancelOnWindowExit);
    };
  }, [session !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const layerHandlersRef = useRef({
    onSelectArrow: (e: React.PointerEvent<SVGElement>, el: CanvasElement): void => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      const screenPt = getLocalScreenPoint(e), worldPt = screenToWorld(screenPt, state.camera);
      if (!readOnly && activeTool === 'eraser') { store.deleteElements([el.id]); setSession({ mode: 'erase', points: [worldPt] }); return; }
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, worldPt); return; }
      beginSelectOrMove(e, el, screenPt, worldPt);
    },
    onStartWaypointDrag: (e: React.PointerEvent<SVGCircleElement>, element: CanvasElement, pointIndex: number, baseWorldPoints: readonly Point[]): void => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, screenToWorld(getLocalScreenPoint(e), state.camera)); return; }
      store.setSelection([element.id]); startGestureSession({ mode: 'waypoint', element: element as Parameters<typeof startGestureSession>[0] extends infer S ? S extends { mode: 'waypoint'; element: infer E } ? E : never : never, pointIndex, baseWorldPoints, initialElements: state.elements });
    },
    onStartMidpointDrag: (e: React.PointerEvent<SVGCircleElement>, element: CanvasElement, segmentIndex: number, baseWorldPoints: readonly Point[]): void => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      const worldPt = screenToWorld(getLocalScreenPoint(e), state.camera);
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, worldPt); return; }
      const initialElements = state.elements;
      const nextPts = [...baseWorldPoints.slice(0, segmentIndex + 1), worldPt, ...baseWorldPoints.slice(segmentIndex + 1)];
      const updated = applyLinearWorldPoints(element as Parameters<typeof applyLinearWorldPoints>[0], nextPts);
      store.upsertElements([updated], { recordHistory: false }); store.setSelection([element.id]);
      startGestureSession({ mode: 'waypoint', element: updated, pointIndex: segmentIndex + 1, baseWorldPoints: nextPts, initialElements });
    },
    onStartEndpointDrag: (e: React.PointerEvent<SVGCircleElement>, arrow: CanvasElement, endpoint: 'start' | 'end', baseWorldPoints: readonly Point[]): void => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, screenToWorld(getLocalScreenPoint(e), state.camera)); return; }
      store.setSelection([arrow.id]); startGestureSession({ mode: 'arrow-endpoint', endpoint, arrow: arrow as Parameters<typeof startGestureSession>[0] extends infer S ? S extends { mode: 'arrow-endpoint'; arrow: infer A } ? A : never : never, baseWorldPoints, initialElements: state.elements, hoveredTargetId: null, hoveredTargetSide: null });
    },
    onRemoveWaypoint: (element: CanvasElement, pointIndex: number, baseWorldPoints: readonly Point[]): void => {
      store.upsertElements([removeLinearWaypoint(element as Parameters<typeof removeLinearWaypoint>[0], baseWorldPoints, pointIndex)], { label: 'Remove bend point' });
    },
  });
  layerHandlersRef.current = {
    onSelectArrow: (e, el) => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      const screenPt = getLocalScreenPoint(e), worldPt = screenToWorld(screenPt, state.camera);
      if (!readOnly && activeTool === 'eraser') { store.deleteElements([el.id]); setSession({ mode: 'erase', points: [worldPt] }); return; }
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, worldPt); return; }
      beginSelectOrMove(e, el, screenPt, worldPt);
    },
    onStartWaypointDrag: (e, element, pointIndex, baseWorldPoints) => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, screenToWorld(getLocalScreenPoint(e), state.camera)); return; }
      store.setSelection([element.id]); startGestureSession({ mode: 'waypoint', element: element as Parameters<typeof applyLinearWorldPoints>[0], pointIndex, baseWorldPoints, initialElements: state.elements });
    },
    onStartMidpointDrag: (e, element, segmentIndex, baseWorldPoints) => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      const worldPt = screenToWorld(getLocalScreenPoint(e), state.camera);
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, worldPt); return; }
      const initialElements = state.elements;
      const nextPts = [...baseWorldPoints.slice(0, segmentIndex + 1), worldPt, ...baseWorldPoints.slice(segmentIndex + 1)];
      const updated = applyLinearWorldPoints(element as Parameters<typeof applyLinearWorldPoints>[0], nextPts);
      store.upsertElements([updated], { recordHistory: false }); store.setSelection([element.id]);
      startGestureSession({ mode: 'waypoint', element: updated, pointIndex: segmentIndex + 1, baseWorldPoints: nextPts, initialElements });
    },
    onStartEndpointDrag: (e, arrow, endpoint, baseWorldPoints) => {
      e.stopPropagation();
      lastPointerIdRef.current = e.pointerId;
      if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, screenToWorld(getLocalScreenPoint(e), state.camera)); return; }
      store.setSelection([arrow.id]); startGestureSession({ mode: 'arrow-endpoint', endpoint, arrow: arrow as Parameters<typeof applyLinearWorldPoints>[0], baseWorldPoints, initialElements: state.elements, hoveredTargetId: null, hoveredTargetSide: null });
    },
    onRemoveWaypoint: (element, pointIndex, baseWorldPoints) => {
      store.upsertElements([removeLinearWaypoint(element as Parameters<typeof removeLinearWaypoint>[0], baseWorldPoints, pointIndex)], { label: 'Remove bend point' });
    },
  };
  const onSelectArrowStable = useCallback(
    (e: React.PointerEvent<SVGElement>, el: CanvasElement): void => {
      layerHandlersRef.current.onSelectArrow(e, el);
    },
    [],
  );
  const onStartWaypointDragStable = useCallback(
    (e: React.PointerEvent<SVGCircleElement>, el: Parameters<typeof applyLinearWorldPoints>[0], idx: number, pts: readonly Point[]): void => {
      layerHandlersRef.current.onStartWaypointDrag(e, el, idx, pts);
    },
    [],
  );
  const onStartMidpointDragStable = useCallback(
    (e: React.PointerEvent<SVGCircleElement>, el: Parameters<typeof applyLinearWorldPoints>[0], idx: number, pts: readonly Point[]): void => {
      layerHandlersRef.current.onStartMidpointDrag(e, el, idx, pts);
    },
    [],
  );
  const onStartEndpointDragStable = useCallback(
    (e: React.PointerEvent<SVGCircleElement>, el: Parameters<typeof applyLinearWorldPoints>[0], endpoint: 'start' | 'end', pts: readonly Point[]): void => {
      layerHandlersRef.current.onStartEndpointDrag(e, el, endpoint, pts);
    },
    [],
  );
  const onRemoveWaypointStable = useCallback(
    (el: Parameters<typeof applyLinearWorldPoints>[0], idx: number, pts: readonly Point[]): void => {
      layerHandlersRef.current.onRemoveWaypoint(el, idx, pts);
    },
    [],
  );

  useEffect(() => {
    const gestureIds = collectActiveGestureIds(session, store.getState().elements);
    activeGestureIdsRef.current = gestureIds;
    store.setLocalInteraction('gesture', gestureIds);
    if (gestureIds.length === 0) {
      return undefined;
    }
    onLocalInteractionChangeRef.current?.(true);
    if (onLiveTransformsChangeRef.current) {
      return undefined;
    }
    const interval = setInterval(() => {
      const ids = activeGestureIdsRef.current;
      if (ids.length > 0) {
        store.bumpElementsVersion(ids, ['geom']);
      }
    }, DRAG_CHECKPOINT_MS);
    return () => {
      clearInterval(interval);
    };
  }, [session?.mode, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const clampedDelta = Math.max(-35, Math.min(35, e.deltaY));
      const nextZoom = Math.max(0.1, Math.min(5, state.camera.zoom * Math.exp(-clampedDelta * (e.deltaMode === 1 ? 0.012 : 0.0028))));
      store.setCamera(zoomCameraAtPoint(state.camera, nextZoom, getLocalScreenPoint(e)));
      return;
    }
    store.setCamera({ ...state.camera, scrollX: state.camera.scrollX - e.deltaX, scrollY: state.camera.scrollY - e.deltaY });
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (readOnly) return;
    e.preventDefault();
    const screenPt = getLocalScreenPoint(e), worldPt = screenToWorld(screenPt, state.camera);
    const hit = findHitElementAtPoint(state.visibleElements, worldPt);
    if (hit && !state.selectedIds.has(hit.id)) store.setSelection([hit.id]);
    setContextMenu({ x: screenPt.x, y: screenPt.y, worldPoint: worldPt, targetId: hit?.id ?? null });
  };

  const hoveredTargetEl = session?.mode === 'create' && session.hoveredTargetId ? state.elements.get(session.hoveredTargetId) : undefined;
  const draftCurrentWorld = session?.mode === 'create'
    ? (session.tool === 'arrow' && hoveredTargetEl && session.hoveredTargetSide ? getPortWorldPoint(hoveredTargetEl, session.hoveredTargetSide) : session.currentWorld)
    : null;
  const draftPreview: DraftCreationPreview | null = session?.mode === 'create' && draftCurrentWorld
    ? { tool: session.tool, startWorld: session.startWorld, currentWorld: draftCurrentWorld, freehandPoints: session.freehandPoints }
    : null;
  const lassoBounds = session?.mode === 'lasso' ? computeLassoBounds(session.startWorld, session.currentWorld) : null;
  const eraserTrail = session?.mode === 'erase' ? session.points : null;
  const isLinking = session?.mode === 'create' || session?.mode === 'arrow-endpoint';
  const hoveredLinkTargetId = isLinking ? session.hoveredTargetId : activeTool === 'arrow' ? (arrowHover?.elementId ?? null) : null;
  const hoveredLinkTargetSide = isLinking ? session.hoveredTargetSide : activeTool === 'arrow' ? (arrowHover?.side ?? null) : null;
  const selectedElements = Array.from(state.selectedIds).map((id) => state.elements.get(id)).filter((el): el is CanvasElement => Boolean(el && !el.isDeleted));
  const renderedElements = cullElementsToViewport(state.visibleElements, state.elements, state.camera, getViewport(), state.selectedIds);
  const ariaAnnouncement = buildCanvasAriaAnnouncement(activeTool, selectedElements, state.visibleElements.length);
  const showStyleIsland = !readOnly && (selectedElements.length > 0 || (activeTool !== 'select' && activeTool !== 'lasso' && activeTool !== 'hand' && activeTool !== 'eraser' && activeTool !== 'laser'));
  const bgStyle = computeCanvasBackgroundStyle(backgroundColor, gridMode, state.camera, 25, activeTheme);
  const surfaceCursor = spacePressed || activeTool === 'hand' ? 'grab' : activeTool === 'laser' ? LASER_CURSOR_STYLE : activeTool === 'eraser' && !readOnly ? ERASER_CURSOR_STYLE : activeTool === 'select' ? 'default' : 'crosshair';
  const nodeCursor = activeTool === 'laser' ? LASER_CURSOR_STYLE : activeTool === 'eraser' && !readOnly ? ERASER_CURSOR_STYLE : spacePressed ? 'grab' : undefined;
  const viewport = getViewport();
  const clampedChatLeft = Math.max(
    CHAT_VIEWPORT_MARGIN,
    Math.min(chatAnchorPos.x + 14, viewport.width - CHAT_BUBBLE_WIDTH - CHAT_VIEWPORT_MARGIN),
  );
  const clampedChatTop = Math.max(
    CHAT_VIEWPORT_MARGIN,
    Math.min(chatAnchorPos.y + 14, viewport.height - CHAT_BUBBLE_HEIGHT - CHAT_VIEWPORT_MARGIN),
  );

  return (
    <div
      ref={surfaceRef} role="application" aria-label="Thoughts Board Canvas" tabIndex={0} data-canvas-theme={activeTheme}
      onPointerDown={handleSurfacePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
      onPointerLeave={() => { if (arrowHover) setArrowHover(null); if (textHoverId) setTextHoverId(null); onCursorMove?.(null); }}
      onWheel={handleWheel} onContextMenu={handleContextMenu} className={className}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden', outline: 'none',
        touchAction: 'none', userSelect: 'none', fontFamily: HAND_DRAWN_FONT_FAMILY, cursor: surfaceCursor, ...bgStyle,
      }}
    >
      <div role="status" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>{ariaAnnouncement}</div>
      {!readOnly && (
        <CanvasSettingsBar
          theme={activeTheme} onChangeTheme={handleThemeChange} backgroundColor={backgroundColor}
          onChangeBackgroundColor={setBackgroundColor} gridMode={gridMode} onChangeGridMode={setGridMode}
          snapToGrid={snapToGrid} onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)} autoExpand={showStyleIsland}
        >
          <StyleIsland
            store={store} selectedElements={selectedElements} activeStyle={activeStyle} activeTool={activeTool}
            onChangeActiveStyle={(patch) => setActiveStyle((prev) => ({ ...prev, ...patch }))} theme={activeTheme} embedded
          />
        </CanvasSettingsBar>
      )}
      {contextMenu && !readOnly && (
        <CanvasContextMenu
          x={contextMenu.x} y={contextMenu.y} worldPoint={contextMenu.worldPoint}
          targetElement={contextMenu.targetId ? (state.elements.get(contextMenu.targetId) ?? null) : null}
          selectedElements={selectedElements} store={store} theme={activeTheme} snapToGrid={snapToGrid}
          onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)} hasClipboard={clipboard.length > 0}
          onCopy={copySelection} onPaste={pasteClipboard} getViewport={getViewport} extraActions={contextMenuActions}
          onClose={() => setContextMenu(null)}
        />
      )}
      <div
        style={{
          position: 'absolute', inset: 0, transformOrigin: '0 0',
          transform: `translate3d(${state.camera.scrollX}px, ${state.camera.scrollY}px, 0) scale(${state.camera.zoom})`, pointerEvents: 'none',
        }}
      >
        {renderedElements.map((el, idx) => (
          <HandDrawnNode
            key={el.id} element={el} store={store} zIndex={el.type === 'container' ? 2 + idx : 10 + idx}
            nodeRef={registerNodeRef(el.id)} onEditingChange={handleNodeEditingChange}
            theme={activeTheme} isSelected={state.selectedIds.has(el.id)}
            isLinkTarget={hoveredLinkTargetId === el.id} isTextTarget={textHoverId === el.id}
            autoEdit={editingId === el.id} onEditDone={handleEditDone}
            activeTargetSide={hoveredLinkTargetId === el.id ? hoveredLinkTargetSide : null}
            readOnly={readOnly} cursor={nodeCursor} onPointerDown={handleElementPointerDown} onStartResize={handleStartResize}
          />
        ))}
        <HandDrawnLayer
          svgRef={svgRef}
          elements={effectiveElements} visibleElements={renderedElements} selectedIds={state.selectedIds}
          readOnly={readOnly} activeTool={activeTool} theme={activeTheme} draftPreview={draftPreview} lassoBounds={lassoBounds} eraserTrail={eraserTrail}
          onSelectArrow={onSelectArrowStable}
          onStartWaypointDrag={onStartWaypointDragStable}
          onStartMidpointDrag={onStartMidpointDragStable}
          onStartEndpointDrag={onStartEndpointDragStable}
          onRemoveWaypoint={onRemoveWaypointStable}
        />
        <CollaboratorsOverlay
          collaborators={collaborators}
          presenceStore={presenceStore}
          elements={effectiveElements}
          registerSelectionRef={registerSelectionRef}
        />
      </div>
      {isChatOpen && !readOnly && (
        <div
          data-testid="local-cursor-chat"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: clampedChatLeft,
            top: clampedChatTop,
            zIndex: 80,
            maxWidth: CHAT_BUBBLE_WIDTH,
            background: localUserColor,
            color: '#f6f6fa',
            borderRadius: '4px 16px 16px 16px',
            padding: '6px 11px',
            boxShadow: '0 8px 24px rgba(14,14,20,0.38)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            pointerEvents: 'auto',
          }}
        >
          {localUserName && (
            <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.85, marginBottom: 2 }}>
              {localUserName}
            </div>
          )}
          {chatMode === 'typing' ? (
            <textarea
              ref={chatTextareaRef}
              rows={1}
              autoFocus
              aria-label="Cursor chat message"
              data-testid="local-cursor-chat-input"
              maxLength={140}
              placeholder="Say something…"
              value={chatText}
              onChange={(e) => {
                const next = e.target.value;
                setChatText(next);
                onCursorChatChange?.(next.trim().length > 0 ? next : null);
                clearChatTimers();
                idleChatTimerRef.current = setTimeout(() => {
                  closeCursorChat(true);
                }, 5_000);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  closeCursorChat(true);
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  const trimmed = chatText.trim();
                  if (!trimmed) {
                    closeCursorChat(true);
                    return;
                  }
                  setChatText(trimmed);
                  setChatMode('pinned');
                  onCursorChatChange?.(trimmed);
                  clearChatTimers();
                  pinnedChatTimerRef.current = setTimeout(() => {
                    closeCursorChat(true);
                  }, 4_000);
                }
              }}
              style={{
                width: 224,
                minWidth: 168,
                maxWidth: 248,
                resize: 'none',
                overflow: 'hidden',
                lineHeight: 1.38,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f6f6fa',
                fontSize: 13,
                fontWeight: 500,
                padding: 0,
                display: 'block',
              }}
            />
          ) : (
            <div
              data-testid="local-cursor-chat-pinned"
              style={{
                fontSize: 13,
                fontWeight: 500,
                lineHeight: 1.35,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
              }}
            >
              {chatText}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
