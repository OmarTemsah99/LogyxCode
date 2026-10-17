import {
  bumpElementVersion, getClosestElementSide, HAND_DRAWN_FONT_FAMILY,
  screenToWorld, snapPointToGrid, zoomCameraAtPoint,
  type AnchorSide, type ArrowElement, type CanvasElement, type CanvasTheme,
  type ElementStyle, type Point, type SceneStore, type ToolType,
} from '@logyx/canvas-core';
import React, { useCallback, useRef, useState } from 'react';
import { CanvasContextMenu, useCanvasClipboardShortcuts } from './CanvasContextMenu.js';
import { CanvasSettingsBar, computeCanvasBackgroundStyle, type GridMode } from './CanvasSettingsBar.js';
import {
  computeLassoBounds, ERASER_CURSOR_STYLE, eraseElementsAtWorldPoint,
  finalizeActiveSessionUp, findHitElementAtPoint, LASER_CURSOR_STYLE, stepActiveSessionMove, type ActiveSession,
} from './creationHelpers.js';
import { HandDrawnLayer, type DraftCreationPreview } from './HandDrawnLayer.js';
import { HandDrawnNode, type ResizeHandle } from './HandDrawnNode.js';
import { StyleIsland } from './StyleIsland.js';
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
}

const GRID_SNAP_SIZE = 20;

interface ContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly worldPoint: Point;
  readonly targetId: string | null;
}

export function CanvasView({
  store, className = '', readOnly = false, activeTool = 'select', onToolChange, toolLocked = false,
  theme: controlledTheme, defaultTheme = 'dark', onThemeChange, defaultBackgroundColor,
  defaultGridMode = 'dots', defaultSnapToGrid = false,
}: CanvasViewProps): React.ReactElement {
  const state = useSceneState(store);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [activeStyle, setActiveStyle] = useState<Partial<ElementStyle>>({});
  const [internalTheme, setInternalTheme] = useState<CanvasTheme>(defaultTheme);
  const activeTheme = controlledTheme ?? internalTheme;
  const [backgroundColor, setBackgroundColor] = useState<string>(defaultBackgroundColor ?? (activeTheme === 'dark' ? '#0b0f19' : '#ffffff'));
  const [gridMode, setGridMode] = useState<GridMode>(defaultGridMode);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(defaultSnapToGrid);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const { clipboard, spacePressed, copySelection, pasteClipboard } = useCanvasClipboardShortcuts(store, readOnly);

  const handleThemeChange = (nextTheme: CanvasTheme): void => { setInternalTheme(nextTheme); onThemeChange?.(nextTheme); };

  const snapSize = snapToGrid ? GRID_SNAP_SIZE : 0;

  const getLocalScreenPoint = useCallback((e: React.PointerEvent | React.WheelEvent | React.MouseEvent): Point => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    const cx = Number.isFinite(e.clientX) ? e.clientX : 0;
    const cy = Number.isFinite(e.clientY) ? e.clientY : 0;
    return { x: cx - (rect?.left ?? 0), y: cy - (rect?.top ?? 0) };
  }, []);

  const startCreationSession = (
    tool: ToolType, rawWorldPt: Point, sourceEl?: CanvasElement, explicitSide?: AnchorSide,
  ): void => {
    const worldPt = snapSize > 0 && tool !== 'draw' ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;
    const startTarget = sourceEl ?? findHitElementAtPoint(state.visibleElements, rawWorldPt);
    const startSide = explicitSide ?? (startTarget && tool === 'arrow' ? getClosestElementSide(startTarget, rawWorldPt) : null);
    setSession({
      mode: 'create', tool, startWorld: worldPt, currentWorld: worldPt, freehandPoints: [rawWorldPt],
      startTarget, startSide, hoveredTargetId: null, hoveredTargetSide: null, defaultStyle: activeStyle,
    });
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    setContextMenu(null);
    if (e.button === 2) return;
    const screenPt = getLocalScreenPoint(e);
    if (spacePressed || e.button === 1 || activeTool === 'hand') { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    const worldPt = screenToWorld(screenPt, state.camera);
    if (activeTool === 'eraser' && !readOnly) {
      eraseElementsAtWorldPoint(store, state.visibleElements, worldPt);
      setSession({ mode: 'erase', points: [worldPt] });
      return;
    }
    if (activeTool === 'laser') { setSession({ mode: 'laser', points: [worldPt] }); return; }
    if ((activeTool === 'select' || activeTool === 'lasso') && !readOnly && e.button === 0) {
      const initialSelectedIds = e.shiftKey ? Array.from(state.selectedIds) : [];
      if (!e.shiftKey) store.setSelection([]);
      setSession({ mode: 'lasso', startWorld: worldPt, currentWorld: worldPt, initialSelectedIds });
      return;
    }
    if (activeTool !== 'select' && !readOnly) { startCreationSession(activeTool, worldPt); return; }
    store.setSelection([]);
    setSession({ mode: 'pan', startScreen: screenPt });
  };

  const beginSelectOrMove = (e: React.PointerEvent, element: CanvasElement, screenPt: Point, rawWorldPt: Point): void => {
    const nextSelected = e.shiftKey
      ? Array.from(new Set([...state.selectedIds, element.id]))
      : state.selectedIds.has(element.id) ? Array.from(state.selectedIds) : [element.id];
    store.setSelection(nextSelected);
    if (readOnly || element.locked || activeTool === 'hand' || spacePressed) { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    const worldPt = snapSize > 0 ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;
    setSession({ mode: 'move', lastWorld: worldPt, targetIds: nextSelected, moved: false, initialElements: state.elements });
  };

  const handleElementPointerDown = (e: React.PointerEvent<HTMLDivElement>, element: CanvasElement): void => {
    e.stopPropagation();
    setContextMenu(null);
    if (e.button === 2) return;
    const screenPt = getLocalScreenPoint(e);
    if (spacePressed || e.button === 1 || activeTool === 'hand') { setSession({ mode: 'pan', startScreen: screenPt }); return; }
    const worldPt = screenToWorld(screenPt, state.camera);
    if (activeTool === 'laser') { setSession({ mode: 'laser', points: [worldPt] }); return; }
    if (!readOnly && activeTool === 'lasso') {
      setSession({ mode: 'lasso', startWorld: worldPt, currentWorld: worldPt, initialSelectedIds: e.shiftKey ? Array.from(state.selectedIds) : [] });
      return;
    }
    if (!readOnly && activeTool === 'eraser') {
      store.deleteElements([element.id]);
      setSession({ mode: 'erase', points: [worldPt] });
      return;
    }
    if (!readOnly && (activeTool === 'arrow' || activeTool === 'text')) { startCreationSession(activeTool, worldPt, element); return; }
    if (!readOnly && activeTool !== 'select') { startCreationSession(activeTool, worldPt); return; }
    beginSelectOrMove(e, element, screenPt, worldPt);
  };

  const handleStartResize = (e: React.PointerEvent<HTMLButtonElement>, element: CanvasElement, handle: ResizeHandle): void => {
    e.stopPropagation();
    const rawPt = screenToWorld(getLocalScreenPoint(e), state.camera);
    const startWorld = snapSize > 0 ? snapPointToGrid(rawPt, snapSize) : rawPt;
    setSession({ mode: 'resize', handle, elementId: element.id, startWorld, initialElement: element, initialElements: state.elements });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, state.camera);
    if (!session) {
      if (activeTool === 'laser') setSession({ mode: 'laser', points: [worldPt] });
      return;
    }
    setSession(stepActiveSessionMove(session, screenPt, worldPt, store, state, snapSize));
  };

  const handlePointerUp = (): void => {
    if (!session) return;
    finalizeActiveSessionUp(session, store, state, toolLocked, onToolChange);
    setSession(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const clampedDelta = Math.max(-35, Math.min(35, e.deltaY));
      const zoomSensitivity = e.deltaMode === 1 ? 0.012 : 0.0028;
      const nextZoom = Math.max(0.1, Math.min(5, state.camera.zoom * Math.exp(-clampedDelta * zoomSensitivity)));
      store.setCamera(zoomCameraAtPoint(state.camera, nextZoom, getLocalScreenPoint(e)));
      return;
    }
    store.setCamera({ ...state.camera, scrollX: state.camera.scrollX - e.deltaX, scrollY: state.camera.scrollY - e.deltaY });
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (readOnly) return;
    e.preventDefault();
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, state.camera);
    const hit = findHitElementAtPoint(state.visibleElements, worldPt);
    if (hit && !state.selectedIds.has(hit.id)) store.setSelection([hit.id]);
    setContextMenu({ x: screenPt.x, y: screenPt.y, worldPoint: worldPt, targetId: hit?.id ?? null });
  };

  const draftPreview: DraftCreationPreview | null =
    session?.mode === 'create'
      ? { tool: session.tool, startWorld: session.startWorld, currentWorld: session.currentWorld, freehandPoints: session.freehandPoints }
      : null;
  const lassoBounds = session?.mode === 'lasso' ? computeLassoBounds(session.startWorld, session.currentWorld) : null;
  const eraserTrail = session?.mode === 'erase' ? session.points : null;
  const laserTrail = activeTool === 'laser' && session?.mode === 'laser' ? session.points : null;
  const hoveredLinkTargetId = session?.mode === 'create' || session?.mode === 'arrow-endpoint' ? session.hoveredTargetId : null;
  const hoveredLinkTargetSide = session?.mode === 'create' || session?.mode === 'arrow-endpoint' ? session.hoveredTargetSide : null;

  const selectedElements = Array.from(state.selectedIds)
    .map((id) => state.elements.get(id))
    .filter((el): el is CanvasElement => Boolean(el && !el.isDeleted));
  const showStyleIsland = !readOnly && (selectedElements.length > 0 || (activeTool !== 'select' && activeTool !== 'lasso' && activeTool !== 'hand' && activeTool !== 'eraser' && activeTool !== 'laser'));
  const bgStyle = computeCanvasBackgroundStyle(backgroundColor, gridMode, state.camera, GRID_SNAP_SIZE, activeTheme);
  const surfaceCursor = spacePressed || activeTool === 'hand' ? 'grab' : activeTool === 'laser' ? LASER_CURSOR_STYLE : activeTool === 'eraser' && !readOnly ? ERASER_CURSOR_STYLE : activeTool === 'select' ? 'default' : 'crosshair';
  const nodeCursor = activeTool === 'laser' ? LASER_CURSOR_STYLE : activeTool === 'eraser' && !readOnly ? ERASER_CURSOR_STYLE : spacePressed ? 'grab' : undefined;

  return (
    <div
      ref={surfaceRef}
      role="application"
      aria-label="Thoughts Board Canvas"
      data-canvas-theme={activeTheme}
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => { if (session?.mode === 'laser') setSession(null); }}
      onWheel={handleWheel}
      onContextMenu={handleContextMenu}
      className={className}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden',
        touchAction: 'none', userSelect: 'none', fontFamily: HAND_DRAWN_FONT_FAMILY,
        cursor: surfaceCursor, ...bgStyle,
      }}
    >
      {!readOnly && (
        <CanvasSettingsBar
          theme={activeTheme} onChangeTheme={handleThemeChange} backgroundColor={backgroundColor}
          onChangeBackgroundColor={setBackgroundColor} gridMode={gridMode} onChangeGridMode={setGridMode}
          snapToGrid={snapToGrid} onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)} autoExpand={showStyleIsland}
        >
          <StyleIsland
            store={store} selectedElements={selectedElements} activeStyle={activeStyle}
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
          onCopy={copySelection} onPaste={pasteClipboard} onClose={() => setContextMenu(null)}
        />
      )}

      <div
        style={{
          position: 'absolute', inset: 0, transformOrigin: '0 0',
          transform: `translate3d(${state.camera.scrollX}px, ${state.camera.scrollY}px, 0) scale(${state.camera.zoom})`,
          pointerEvents: 'none',
        }}
      >
        {state.visibleElements.map((el, idx) => (
          <HandDrawnNode
            key={el.id} element={el} store={store} zIndex={el.type === 'container' ? 2 + idx : 10 + idx}
            theme={activeTheme} isSelected={state.selectedIds.has(el.id)}
            isLinkTarget={hoveredLinkTargetId === el.id} activeTargetSide={hoveredLinkTargetId === el.id ? hoveredLinkTargetSide : null}
            readOnly={readOnly} cursor={nodeCursor}
            onPointerDown={handleElementPointerDown}
            onStartQuickLink={(e, sourceEl, anchorWorld, side) => { e.stopPropagation(); startCreationSession('arrow', anchorWorld, sourceEl, side); }}
            onStartResize={handleStartResize}
          />
        ))}

        <HandDrawnLayer
          elements={state.elements} visibleElements={state.visibleElements} selectedIds={state.selectedIds}
          readOnly={readOnly} theme={activeTheme} draftPreview={draftPreview} lassoBounds={lassoBounds} eraserTrail={eraserTrail} laserTrail={laserTrail}
          onSelectArrow={(e, el) => {
            e.stopPropagation();
            const screenPt = getLocalScreenPoint(e);
            const worldPt = screenToWorld(screenPt, state.camera);
            if (!readOnly && activeTool === 'eraser') {
              store.deleteElements([el.id]);
              setSession({ mode: 'erase', points: [worldPt] });
              return;
            }
            if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') { startCreationSession(activeTool, worldPt); return; }
            beginSelectOrMove(e, el, screenPt, worldPt);
          }}
          onStartCurveDrag={(e, arrow, chordMidpoint) => { e.stopPropagation(); store.setSelection([arrow.id]); setSession({ mode: 'curve', arrow, chordMidpoint, initialElements: state.elements }); }}
          onStartEndpointDrag={(e, arrow, endpoint, fixedOppositePoint) => { e.stopPropagation(); store.setSelection([arrow.id]); setSession({ mode: 'arrow-endpoint', endpoint, arrow, fixedOppositePoint, initialElements: state.elements, hoveredTargetId: null, hoveredTargetSide: null }); }}
          onResetArrowCurve={(arrow) => store.upsertElements([bumpElementVersion<ArrowElement>(arrow, { controlPoint: null })], { label: 'Reset arrow curve' })}
        />
      </div>
    </div>
  );
}

