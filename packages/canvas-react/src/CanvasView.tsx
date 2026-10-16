import {
  getSubtreeSummary,
  resolveArrowEndpoints,
  screenToWorld,
  zoomCameraAtPoint,
  type ArrowElement,
  type CanvasElement,
  type Point,
  type SceneStore,
} from '@logyx/canvas-core';
import React, { useCallback, useRef, useState } from 'react';
import { useSceneState } from './useSceneStore.js';

export interface CanvasViewProps {
  readonly store: SceneStore;
  readonly className?: string;
  readonly readOnly?: boolean;
}

interface DragSession {
  readonly mode: 'pan' | 'move';
  readonly startScreen: Point;
  readonly lastWorld: Point;
  readonly targetIds: readonly string[];
}

export function CanvasView({
  store,
  className = '',
  readOnly = false,
}: CanvasViewProps): React.ReactElement {
  const state = useSceneState(store);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<DragSession | null>(null);

  const getLocalScreenPoint = useCallback((e: React.PointerEvent | React.WheelEvent): Point => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    const cx = Number.isFinite(e.clientX) ? e.clientX : 0;
    const cy = Number.isFinite(e.clientY) ? e.clientY : 0;
    return {
      x: cx - (rect?.left ?? 0),
      y: cy - (rect?.top ?? 0),
    };
  }, []);

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.target !== surfaceRef.current) return;
    store.setSelection([]);
    const screenPt = getLocalScreenPoint(e);
    setDrag({
      mode: 'pan',
      startScreen: screenPt,
      lastWorld: screenToWorld(screenPt, state.camera),
      targetIds: [],
    });
  };

  const handleElementPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    element: CanvasElement,
  ): void => {
    e.stopPropagation();
    const nextSelected = e.shiftKey
      ? Array.from(new Set([...state.selectedIds, element.id]))
      : [element.id];
    store.setSelection(nextSelected);
    if (readOnly || element.locked) return;

    const screenPt = getLocalScreenPoint(e);
    setDrag({
      mode: 'move',
      startScreen: screenPt,
      lastWorld: screenToWorld(screenPt, state.camera),
      targetIds: nextSelected,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!drag) return;
    const screenPt = getLocalScreenPoint(e);
    if (drag.mode === 'pan') {
      const dx = screenPt.x - drag.startScreen.x;
      const dy = screenPt.y - drag.startScreen.y;
      store.setCamera({
        ...state.camera,
        scrollX: state.camera.scrollX + dx,
        scrollY: state.camera.scrollY + dy,
      });
      setDrag({ ...drag, startScreen: screenPt });
      return;
    }

    const currentWorld = screenToWorld(screenPt, state.camera);
    const delta = {
      x: Math.round(currentWorld.x - drag.lastWorld.x),
      y: Math.round(currentWorld.y - drag.lastWorld.y),
    };
    if (delta.x !== 0 || delta.y !== 0) {
      store.moveElements(drag.targetIds, delta);
      setDrag({ ...drag, lastWorld: currentWorld });
    }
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

  const arrows = state.visibleElements.filter(
    (el): el is ArrowElement => el.type === 'arrow',
  );
  const nodes = state.visibleElements.filter((el) => el.type !== 'arrow');

  return (
    <div
      ref={surfaceRef}
      role="application"
      aria-label="Thoughts Board Canvas"
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => setDrag(null)}
      onWheel={handleWheel}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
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
        <svg
          width="4000"
          height="4000"
          style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
        >
          {arrows.map((arrow) => {
            const resolved = resolveArrowEndpoints(arrow, state.elements);
            if (!resolved) return null;
            return (
              <g key={arrow.id}>
                <line
                  x1={resolved.startPoint.x}
                  y1={resolved.startPoint.y}
                  x2={resolved.endPoint.x}
                  y2={resolved.endPoint.y}
                  stroke={arrow.style.stroke}
                  strokeWidth={arrow.style.strokeWidth}
                  strokeDasharray={
                    resolved.isStartProxied || resolved.isEndProxied ? '6 4' : undefined
                  }
                />
              </g>
            );
          })}
        </svg>

        {nodes.map((el) => {
          const isSelected = state.selectedIds.has(el.id);
          const summary =
            el.type === 'container' ? getSubtreeSummary(state.elements, el.id) : null;

          return (
            <div
              key={el.id}
              data-element-id={el.id}
              data-element-type={el.type}
              onPointerDown={(e) => handleElementPointerDown(e, el)}
              style={{
                position: 'absolute',
                left: el.x,
                top: el.y,
                width: el.width,
                height: el.height,
                borderRadius: el.style.roundness,
                border: `${el.style.strokeWidth}px ${el.type === 'container' && !el.collapsed ? 'dashed' : 'solid'} ${isSelected ? '#6155f5' : el.style.stroke}`,
                background: el.style.fill,
                boxShadow: isSelected ? '0 0 0 2px rgba(97, 85, 245, 0.35)' : undefined,
                padding: '12px',
                pointerEvents: 'auto',
                cursor: readOnly ? 'default' : 'grab',
                boxSizing: 'border-box',
              }}
            >
              {el.type === 'container' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    fontWeight: 600,
                    fontSize: '13px',
                  }}
                >
                  <span>{el.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {summary && summary.totalDescendantCount > 0 && (
                      <span
                        style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: 'rgba(97, 85, 245, 0.2)',
                        }}
                      >
                        {summary.totalDescendantCount} items
                      </span>
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        aria-label={el.collapsed ? `Expand ${el.label}` : `Collapse ${el.label}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          store.toggleContainerCollapse(el.id);
                        }}
                        style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(97, 85, 245, 0.4)',
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        {el.collapsed ? 'Expand' : 'Collapse'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {el.type === 'card' && (
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '6px' }}>
                    {el.title}
                  </div>
                  <div style={{ fontSize: '12px', opacity: 0.85, whiteSpace: 'pre-wrap' }}>
                    {el.text || 'Empty Fokera note'}
                  </div>
                </div>
              )}

              {(el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond') && (
                <div style={{ fontSize: '13px', fontWeight: 500 }}>{el.label}</div>
              )}

              {el.type === 'text' && (
                <div style={{ fontSize: `${el.style.fontSize}px` }}>{el.text}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
