import {
  HAND_DRAWN_FONT_FAMILY,
  type CanvasElement,
  type CollaboratorPresence,
} from '@logyx/canvas-core';
import React, { useCallback, useEffect, useRef } from 'react';

export interface CollaboratorsOverlayProps {
  readonly collaborators?: readonly CollaboratorPresence[];
  readonly elements: ReadonlyMap<string, CanvasElement>;
  readonly registerSelectionRef?: (elementId: string) => (node: HTMLDivElement | null) => void;
}

interface CursorCoords {
  x: number;
  y: number;
}

const SMOOTHING_RATE = 22;
const SNAP_DISTANCE_PX = 800;
const STOP_EPSILON_PX = 0.35;
const MIN_DT_SEC = 0.004;
const MAX_DT_SEC = 0.05;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyCursorTransform(el: HTMLDivElement, coords: CursorCoords): void {
  el.style.transform = `translate3d(${coords.x - 2}px, ${coords.y - 2}px, 0)`;
}

export function CollaboratorsOverlay({
  collaborators = [],
  elements,
  registerSelectionRef,
}: CollaboratorsOverlayProps): React.ReactElement | null {
  const cursorNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const cursorRefCallbacksRef = useRef<Map<string, (node: HTMLDivElement | null) => void>>(new Map());
  const latestCursorCoordsRef = useRef<Map<string, CursorCoords>>(new Map());
  const targetCoordsRef = useRef<Map<string, CursorCoords>>(new Map());
  const renderedCoordsRef = useRef<Map<string, CursorCoords>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const nextLatestCursors = new Map<string, CursorCoords>();
  for (const collab of collaborators) {
    if (!collab.cursor) continue;
    nextLatestCursors.set(collab.clientId || collab.userId, {
      x: collab.cursor.x,
      y: collab.cursor.y,
    });
  }
  latestCursorCoordsRef.current = nextLatestCursors;

  const setCursorNodeRef = useCallback(
    (collabKey: string): ((node: HTMLDivElement | null) => void) => {
      const cached = cursorRefCallbacksRef.current.get(collabKey);
      if (cached) return cached;
      const cb = (node: HTMLDivElement | null): void => {
        if (!node) {
          cursorNodesRef.current.delete(collabKey);
          return;
        }
        cursorNodesRef.current.set(collabKey, node);
        const current =
          renderedCoordsRef.current.get(collabKey) ??
          targetCoordsRef.current.get(collabKey) ??
          latestCursorCoordsRef.current.get(collabKey);
        if (current) {
          applyCursorTransform(node, current);
        }
      };
      cursorRefCallbacksRef.current.set(collabKey, cb);
      return cb;
    },
    [],
  );

  useEffect(() => {
    const activeIds = new Set<string>();
    const targets = targetCoordsRef.current;
    const rendered = renderedCoordsRef.current;
    const reduceMotion = prefersReducedMotion();
    let needsAnimation = false;

    for (const collab of collaborators) {
      if (!collab.cursor) continue;
      const collabKey = collab.clientId || collab.userId;
      activeIds.add(collabKey);
      const nextTarget: CursorCoords = { x: collab.cursor.x, y: collab.cursor.y };
      targets.set(collabKey, nextTarget);

      const prevRendered = rendered.get(collabKey);
      const shouldSnap =
        reduceMotion ||
        !prevRendered ||
        Math.hypot(nextTarget.x - prevRendered.x, nextTarget.y - prevRendered.y) >
          SNAP_DISTANCE_PX;

      if (shouldSnap) {
        const snapped = { x: nextTarget.x, y: nextTarget.y };
        rendered.set(collabKey, snapped);
        const node = cursorNodesRef.current.get(collabKey);
        if (node) applyCursorTransform(node, snapped);
      } else if (
        Math.hypot(nextTarget.x - prevRendered.x, nextTarget.y - prevRendered.y) >
        STOP_EPSILON_PX
      ) {
        needsAnimation = true;
      }
    }

    for (const id of Array.from(targets.keys())) {
      if (!activeIds.has(id)) {
        targets.delete(id);
        rendered.delete(id);
      }
    }

    if (!needsAnimation || rafIdRef.current !== null) {
      return undefined;
    }

    lastFrameTimeRef.current = 0;

    const tick = (now: number): void => {
      const prevTime = lastFrameTimeRef.current || now - 16;
      const dt = Math.min(MAX_DT_SEC, Math.max(MIN_DT_SEC, (now - prevTime) / 1000));
      lastFrameTimeRef.current = now;
      const alpha = 1 - Math.exp(-dt * SMOOTHING_RATE);

      let keepRunning = false;
      for (const [userId, target] of targets.entries()) {
        const current = rendered.get(userId) ?? { x: target.x, y: target.y };
        const dx = target.x - current.x;
        const dy = target.y - current.y;
        if (Math.hypot(dx, dy) <= STOP_EPSILON_PX) {
          current.x = target.x;
          current.y = target.y;
        } else {
          current.x += dx * alpha;
          current.y += dy * alpha;
          keepRunning = true;
        }
        rendered.set(userId, current);
        const node = cursorNodesRef.current.get(userId);
        if (node) applyCursorTransform(node, current);
      }

      if (keepRunning) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
    return undefined;
  }, [collaborators]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  if (collaborators.length === 0) return null;

  return (
    <div
      data-testid="collaborators-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 60,
      }}
    >
      {collaborators.map((collab) => {
        const collabKey = collab.clientId || collab.userId;
        return (
        <React.Fragment key={collabKey}>
          {collab.selectedIds.map((elId) => {
            const el = elements.get(elId);
            if (!el || el.isDeleted || el.type === 'arrow' || el.type === 'line') {
              return null;
            }
            return (
              <div
                key={`sel-${collabKey}-${elId}`}
                ref={registerSelectionRef?.(elId)}
                data-testid={`collaborator-selection-${collab.userId}-${elId}`}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  transform: `translate3d(${el.x - 4}px, ${el.y - 4}px, 0)`,
                  willChange: 'transform',
                  width: el.width + 8,
                  height: el.height + 8,
                  border: `2px dashed ${collab.color}`,
                  borderRadius: 8,
                  boxSizing: 'border-box',
                  pointerEvents: 'none',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: -20,
                    right: 0,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontSize: 10,
                    fontWeight: 700,
                    fontFamily: 'system-ui, sans-serif',
                    padding: '1px 6px',
                    borderRadius: 4,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 6px rgba(14,14,20,0.28)',
                  }}
                >
                  {collab.name}
                </span>
              </div>
            );
          })}

          {collab.cursor && (
            <div
              ref={setCursorNodeRef(collabKey)}
              data-testid={`collaborator-cursor-${collab.userId}`}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                willChange: 'transform',
                pointerEvents: 'none',
              }}
            >
              <svg
                width="18"
                height="22"
                viewBox="0 0 18 22"
                 fill="none"
                style={{ filter: 'drop-shadow(0 2px 4px rgba(14,14,20,0.38))' }}
              >
                <path
                  d="M2 2L15.5 11.2L9.2 12.6L6.4 18.8L2 2Z"
                  fill={collab.color}
                  stroke="#f6f6fa"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              {collab.chatMessage && collab.chatMessage.trim().length > 0 ? (
                <div
                  data-testid={`collaborator-chat-${collab.userId}`}
                  style={{
                    marginLeft: 12,
                    marginTop: -4,
                    maxWidth: 240,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontFamily: 'system-ui, -apple-system, sans-serif',
                    padding: '6px 11px',
                    borderRadius: '4px 16px 16px 16px',
                    boxShadow: '0 6px 20px rgba(14,14,20,0.34)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      opacity: 0.85,
                      marginBottom: 1,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {collab.name}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      lineHeight: 1.35,
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                    }}
                  >
                    {collab.chatMessage}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    marginLeft: 12,
                    marginTop: -4,
                    background: collab.color,
                    color: '#f6f6fa',
                    fontFamily: HAND_DRAWN_FONT_FAMILY,
                    fontSize: 13,
                    fontWeight: 700,
                    padding: '1px 8px',
                    borderRadius: 999,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 8px rgba(14,14,20,0.3)',
                  }}
                >
                  {collab.name}
                </div>
              )}
            </div>
          )}
        </React.Fragment>
        );
      })}
    </div>
  );
}
