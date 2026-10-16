import {
  bumpElementVersion,
  HAND_DRAWN_FONT_FAMILY,
  screenToWorld,
  zoomCameraAtPoint,
  type ArrowElement,
  type CanvasElement,
  type Point,
  type SceneStore,
  type ToolType,
} from '@logyx/canvas-core';
import React, { useCallback, useRef, useState } from 'react';
import {
  finalizeActiveSessionUp,
  findHitElementAtPoint,
  stepActiveSessionMove,
  type ActiveSession,
} from './creationHelpers.js';
import {
  HandDrawnLayer,
  type DraftCreationPreview,
} from './HandDrawnLayer.js';
import { HandDrawnNode } from './HandDrawnNode.js';
import { useSceneState } from './useSceneStore.js';

export interface CanvasViewProps {
  readonly store: SceneStore;
  readonly className?: string;
  readonly readOnly?: boolean;
  readonly activeTool?: ToolType;
  readonly onToolChange?: (tool: ToolType) => void;
  readonly toolLocked?: boolean;
}

export function CanvasView({
  store,
  className = '',
  readOnly = false,
  activeTool = 'select',
  onToolChange,
  toolLocked = false,
}: CanvasViewProps): React.ReactElement {
  const state = useSceneState(store);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);

  const getLocalScreenPoint = useCallback(
    (e: React.PointerEvent | React.WheelEvent): Point => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const cx = Number.isFinite(e.clientX) ? e.clientX : 0;
      const cy = Number.isFinite(e.clientY) ? e.clientY : 0;
      return {
        x: cx - (rect?.left ?? 0),
        y: cy - (rect?.top ?? 0),
      };
    },
    [],
  );

  const startCreationSession = (tool: ToolType, worldPt: Point, sourceEl?: CanvasElement): void => {
    const startTarget = sourceEl ?? findHitElementAtPoint(state.visibleElements, worldPt);
    setSession({
      mode: 'create',
      tool,
      startWorld: worldPt,
      currentWorld: worldPt,
      freehandPoints: [worldPt],
      startTarget,
      hoveredTargetId: null,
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

    const nextSelected = e.shiftKey
      ? Array.from(new Set([...state.selectedIds, element.id]))
      : [element.id];
    store.setSelection(nextSelected);
    if (readOnly || element.locked || activeTool === 'hand') {
      setSession({ mode: 'pan', startScreen: screenPt });
      return;
    }
    setSession({
      mode: 'move',
      lastWorld: worldPt,
      targetIds: nextSelected,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!session) return;
    const screenPt = getLocalScreenPoint(e);
    const worldPt = screenToWorld(screenPt, state.camera);
    setSession(stepActiveSessionMove(session, screenPt, worldPt, store, state));
  };

  const handlePointerUp = (): void => {
    if (!session) return;
    finalizeActiveSessionUp(session, store, state, toolLocked, onToolChange);
    setSession(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const anchor = getLocalScreenPoint(e);
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      store.setCamera(zoomCameraAtPoint(state.camera, state.camera.zoom * factor, anchor));
      return;
    }
    store.setCamera({
      ...state.camera,
      scrollX: state.camera.scrollX - e.deltaX,
      scrollY: state.camera.scrollY - e.deltaY,
    });
  };

  const draftPreview: DraftCreationPreview | null =
    session?.mode === 'create'
      ? {
          tool: session.tool,
          startWorld: session.startWorld,
          currentWorld: session.currentWorld,
          freehandPoints: session.freehandPoints,
        }
      : null;
  const hoveredLinkTargetId = session?.mode === 'create' ? session.hoveredTargetId : null;

  return (
    <div
      ref={surfaceRef}
      role="application"
      aria-label="Thoughts Board Canvas"
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        fontFamily: HAND_DRAWN_FONT_FAMILY,
        cursor:
          activeTool === 'hand' ? 'grab' : activeTool === 'select' ? 'default' : 'crosshair',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '0 0',
          transform: `translate3d(${state.camera.scrollX}px, ${state.camera.scrollY}px, 0) scale(${state.camera.zoom})`,
          pointerEvents: 'none',
        }}
      >
        <HandDrawnLayer
          elements={state.elements}
          visibleElements={state.visibleElements}
          selectedIds={state.selectedIds}
          readOnly={readOnly}
          draftPreview={draftPreview}
          onSelectArrow={(e, arrow) => {
            e.stopPropagation();
            if (!readOnly && activeTool === 'eraser') {
              store.deleteElements([arrow.id]);
              return;
            }
            store.setSelection([arrow.id]);
          }}
          onStartCurveDrag={(e, arrow, chordMidpoint) => {
            e.stopPropagation();
            store.setSelection([arrow.id]);
            setSession({ mode: 'curve', arrow, chordMidpoint });
          }}
          onResetArrowCurve={(arrow) => {
            const reset = bumpElementVersion<ArrowElement>(arrow, { controlPoint: null });
            store.upsertElements([reset], { label: 'Reset arrow curve' });
          }}
        />

        {state.visibleElements.map((el) => (
          <HandDrawnNode
            key={el.id}
            element={el}
            store={store}
            isSelected={state.selectedIds.has(el.id)}
            isLinkTarget={hoveredLinkTargetId === el.id}
            readOnly={readOnly}
            onPointerDown={handleElementPointerDown}
            onStartQuickLink={(e, sourceEl) => {
              e.stopPropagation();
              const screenPt = getLocalScreenPoint(e);
              const worldPt = screenToWorld(screenPt, state.camera);
              startCreationSession('arrow', worldPt, sourceEl);
            }}
          />
        ))}
      </div>
    </div>
  );
}
