import {
  bumpElementVersion,
  getClosestElementSide,
  HAND_DRAWN_FONT_FAMILY,
  screenToWorld,
  snapPointToGrid,
  zoomCameraAtPoint,
  type AnchorSide,
  type ArrowElement,
  type CanvasElement,
  type CanvasTheme,
  type ElementStyle,
  type Point,
  type SceneStore,
  type ToolType,
} from '@logyx/canvas-core';
import React, { useCallback, useRef, useState } from 'react';
import { CanvasSettingsBar, computeCanvasBackgroundStyle, type GridMode } from './CanvasSettingsBar.js';
import { finalizeActiveSessionUp, findHitElementAtPoint, stepActiveSessionMove, type ActiveSession } from './creationHelpers.js';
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
  const [backgroundColor, setBackgroundColor] = useState<string>(
    defaultBackgroundColor ?? (activeTheme === 'dark' ? '#0b0f19' : '#ffffff'),
  );
  const [gridMode, setGridMode] = useState<GridMode>(defaultGridMode);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(defaultSnapToGrid);

  const handleThemeChange = (nextTheme: CanvasTheme): void => {
    setInternalTheme(nextTheme);
    onThemeChange?.(nextTheme);
  };

  const snapSize = snapToGrid ? GRID_SNAP_SIZE : 0;

  const getLocalScreenPoint = useCallback((e: React.PointerEvent | React.WheelEvent): Point => {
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
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, state.camera);
    if (activeTool !== 'select' && activeTool !== 'hand' && activeTool !== 'eraser' && !readOnly) {
      startCreationSession(activeTool, worldPt);
      return;
    }
    store.setSelection([]);
    setSession({ mode: 'pan', startScreen: screenPt });
  };

  const beginSelectOrMove = (e: React.PointerEvent, element: CanvasElement, screenPt: Point, rawWorldPt: Point): void => {
    const nextSelected = e.shiftKey ? Array.from(new Set([...state.selectedIds, element.id])) : [element.id];
    store.setSelection(nextSelected);
    if (readOnly || element.locked || activeTool === 'hand') {
      setSession({ mode: 'pan', startScreen: screenPt });
      return;
    }
    const worldPt = snapSize > 0 ? snapPointToGrid(rawWorldPt, snapSize) : rawWorldPt;
    setSession({ mode: 'move', lastWorld: worldPt, targetIds: nextSelected, moved: false, initialElements: state.elements });
  };


  const handleElementPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void => {
    e.stopPropagation();
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, state.camera);

    if (!readOnly && activeTool === 'eraser') {
      store.deleteElements([element.id]);
      return;
    }
    if (!readOnly && activeTool === 'arrow') {
      startCreationSession('arrow', worldPt, element);
      return;
    }
    if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') {
      startCreationSession(activeTool, worldPt);
      return;
    }
    beginSelectOrMove(e, element, screenPt, worldPt);
  };

  const handleStartResize = (e: React.PointerEvent<HTMLButtonElement>, element: CanvasElement, handle: ResizeHandle): void => {
    e.stopPropagation();
    const rawPt = screenToWorld(getLocalScreenPoint(e), state.camera);
    const startWorld = snapSize > 0 ? snapPointToGrid(rawPt, snapSize) : rawPt;
    setSession({ mode: 'resize', handle, elementId: element.id, startWorld, initialElement: element, initialElements: state.elements });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!session) return;
    const screenPt = getLocalScreenPoint(e);
    setSession(stepActiveSessionMove(session, screenPt, screenToWorld(screenPt, state.camera), store, state, snapSize));
  };

  const handlePointerUp = (): void => {
    if (!session) return;
    finalizeActiveSessionUp(session, store, state, toolLocked, onToolChange);
    setSession(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      store.setCamera(zoomCameraAtPoint(state.camera, state.camera.zoom * (e.deltaY < 0 ? 1.1 : 0.9), getLocalScreenPoint(e)));
      return;
    }
    store.setCamera({ ...state.camera, scrollX: state.camera.scrollX - e.deltaX, scrollY: state.camera.scrollY - e.deltaY });
  };

  const draftPreview: DraftCreationPreview | null =
    session?.mode === 'create'
      ? { tool: session.tool, startWorld: session.startWorld, currentWorld: session.currentWorld, freehandPoints: session.freehandPoints }
      : null;
  const hoveredLinkTargetId = session?.mode === 'create' || session?.mode === 'arrow-endpoint' ? session.hoveredTargetId : null;
  const hoveredLinkTargetSide = session?.mode === 'create' || session?.mode === 'arrow-endpoint' ? session.hoveredTargetSide : null;

  const selectedElements = Array.from(state.selectedIds)
    .map((id) => state.elements.get(id))
    .filter((el): el is CanvasElement => Boolean(el && !el.isDeleted));
  const showStyleIsland = !readOnly && (selectedElements.length > 0 || (activeTool !== 'select' && activeTool !== 'hand' && activeTool !== 'eraser'));
  const bgStyle = computeCanvasBackgroundStyle(backgroundColor, gridMode, state.camera, GRID_SNAP_SIZE, activeTheme);

  return (
    <div
      ref={surfaceRef}
      role="application"
      aria-label="Thoughts Board Canvas"
      data-canvas-theme={activeTheme}
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
      className={className}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden',
        touchAction: 'none', userSelect: 'none', fontFamily: HAND_DRAWN_FONT_FAMILY,
        cursor: activeTool === 'hand' ? 'grab' : activeTool === 'select' ? 'default' : 'crosshair',
        ...bgStyle,
      }}
    >
      {!readOnly && (
        <CanvasSettingsBar
          theme={activeTheme}
          onChangeTheme={handleThemeChange}
          backgroundColor={backgroundColor}
          onChangeBackgroundColor={setBackgroundColor}
          gridMode={gridMode}
          onChangeGridMode={setGridMode}
          snapToGrid={snapToGrid}
          onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)}
        />
      )}

      {showStyleIsland && (
        <StyleIsland
          store={store}
          selectedElements={selectedElements}
          activeStyle={activeStyle}
          onChangeActiveStyle={(patch) => setActiveStyle((prev) => ({ ...prev, ...patch }))}
          theme={activeTheme}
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
            key={el.id}
            element={el}
            store={store}
            zIndex={el.type === 'container' ? 2 + idx : 10 + idx}
            theme={activeTheme}
            isSelected={state.selectedIds.has(el.id)}
            isLinkTarget={hoveredLinkTargetId === el.id}
            activeTargetSide={hoveredLinkTargetId === el.id ? hoveredLinkTargetSide : null}
            readOnly={readOnly}
            onPointerDown={handleElementPointerDown}
            onStartQuickLink={(e, sourceEl, anchorWorld, side) => {
              e.stopPropagation();
              startCreationSession('arrow', anchorWorld, sourceEl, side);
            }}
            onStartResize={handleStartResize}
          />
        ))}

        <HandDrawnLayer
          elements={state.elements}
          visibleElements={state.visibleElements}
          selectedIds={state.selectedIds}
          readOnly={readOnly}
          theme={activeTheme}
          draftPreview={draftPreview}

          onSelectArrow={(e, el) => {
            e.stopPropagation();
            if (!readOnly && activeTool === 'eraser') {
              store.deleteElements([el.id]);
              return;
            }
            const screenPt = getLocalScreenPoint(e);
            const worldPt = screenToWorld(screenPt, state.camera);
            if (!readOnly && activeTool !== 'select' && activeTool !== 'hand') {
              startCreationSession(activeTool, worldPt);
              return;
            }
            beginSelectOrMove(e, el, screenPt, worldPt);
          }}
          onStartCurveDrag={(e, arrow, chordMidpoint) => {
            e.stopPropagation();
            store.setSelection([arrow.id]);
            setSession({ mode: 'curve', arrow, chordMidpoint, initialElements: state.elements });
          }}
          onStartEndpointDrag={(e, arrow, endpoint, fixedOppositePoint) => {
            e.stopPropagation();
            store.setSelection([arrow.id]);
            setSession({ mode: 'arrow-endpoint', endpoint, arrow, fixedOppositePoint, initialElements: state.elements, hoveredTargetId: null, hoveredTargetSide: null });
          }}
          onResetArrowCurve={(arrow) => {
            store.upsertElements([bumpElementVersion<ArrowElement>(arrow, { controlPoint: null })], { label: 'Reset arrow curve' });
          }}
        />
      </div>
    </div>
  );
}
