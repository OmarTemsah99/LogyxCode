import {
  type CanvasElement,
  type CollaboratorPresence,
  type ElementLiveTransform,
  type SceneStore,
} from '@logyx/canvas-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface TransformCoords {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

interface LatchedTarget {
  coords: TransformCoords;
  settledVersion: number | null;
  expiresAt: number;
}

const SMOOTHING_RATE = 24;
const SNAP_DISTANCE_PX = 800;
const STOP_EPSILON_PX = 0.35;
const MIN_DT_SEC = 0.004;
const MAX_DT_SEC = 0.05;
const LATCH_HOLD_MS = 250;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyNodeTransform(node: HTMLDivElement, coords: TransformCoords): void {
  node.style.transform = `translate3d(${coords.x}px, ${coords.y}px, 0)`;
}

function collectBoundEndpointIds(
  elements: ReadonlyMap<string, CanvasElement>,
): Set<string> {
  const bound = new Set<string>();
  for (const el of elements.values()) {
    if (el.isDeleted || el.type !== 'arrow') continue;
    if (el.startBinding?.elementId) bound.add(el.startBinding.elementId);
    if (el.endBinding?.elementId) bound.add(el.endBinding.elementId);
  }
  return bound;
}

export interface UseRemoteTransformsResult {
  readonly registerNodeRef: (elementId: string) => (node: HTMLDivElement | null) => void;
  readonly effectiveElements: ReadonlyMap<string, CanvasElement>;
}

export function useRemoteTransforms(
  store: SceneStore,
  elements: ReadonlyMap<string, CanvasElement>,
  collaborators: readonly CollaboratorPresence[],
): UseRemoteTransformsResult {
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const targetCoordsRef = useRef<Map<string, TransformCoords>>(new Map());
  const renderedCoordsRef = useRef<Map<string, TransformCoords>>(new Map());
  const latchedRef = useRef<Map<string, LatchedTarget>>(new Map());
  const liveActiveIdsRef = useRef<Set<string>>(new Set());
  const lastElementVersionRef = useRef<Map<string, number>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const latchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  const [boundOverlay, setBoundOverlay] = useState<ReadonlyMap<string, TransformCoords> | null>(null);

  const registerNodeRef = useCallback(
    (elementId: string) => (node: HTMLDivElement | null) => {
      if (node) {
        nodeRefs.current.set(elementId, node);
        const current =
          renderedCoordsRef.current.get(elementId) ??
          targetCoordsRef.current.get(elementId);
        if (current) {
          applyNodeTransform(node, current);
        }
      } else {
        nodeRefs.current.delete(elementId);
      }
    },
    [],
  );

  const ensureLoop = useCallback((): void => {
    if (rafIdRef.current !== null || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }
    lastFrameTimeRef.current = 0;

    const tick = (now: number): void => {
      const prevTime = lastFrameTimeRef.current || now - 16;
      const dt = Math.min(MAX_DT_SEC, Math.max(MIN_DT_SEC, (now - prevTime) / 1000));
      lastFrameTimeRef.current = now;
      const alpha = 1 - Math.exp(-dt * SMOOTHING_RATE);

      const targets = targetCoordsRef.current;
      const rendered = renderedCoordsRef.current;
      const activeLocal = store.getActiveLocalIds();
      const boundIds = collectBoundEndpointIds(elementsRef.current);
      const nextOverlay = new Map<string, TransformCoords>();
      let keepRunning = false;

      for (const [id, target] of targets) {
        if (activeLocal.has(id)) {
          targets.delete(id);
          continue;
        }
        const current = rendered.get(id) ?? { x: target.x, y: target.y };
        const dx = target.x - current.x;
        const dy = target.y - current.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= STOP_EPSILON_PX) {
          current.x = target.x;
          current.y = target.y;
        } else {
          current.x += dx * alpha;
          current.y += dy * alpha;
          keepRunning = true;
        }
        rendered.set(id, current);
        const node = nodeRefs.current.get(id);
        if (node) applyNodeTransform(node, current);
        if (boundIds.has(id) && (dist > STOP_EPSILON_PX || liveActiveIdsRef.current.has(id))) {
          nextOverlay.set(id, { x: current.x, y: current.y });
        }
      }

      if (nextOverlay.size > 0) {
        setBoundOverlay(nextOverlay);
      } else {
        setBoundOverlay((prev) => (prev === null ? null : null));
      }

      if (keepRunning) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [store]);

  useEffect(() => {
    const activeLocal = store.getActiveLocalIds();
    const reduceMotion = prefersReducedMotion();
    const now = Date.now();
    const prevLive = liveActiveIdsRef.current;
    const nextLive = new Set<string>();
    const incomingLive = new Map<string, ElementLiveTransform>();

    for (const collab of collaborators) {
      if (!collab.liveTransforms || collab.liveTransforms.length === 0) continue;
      for (const tr of collab.liveTransforms) {
        if (activeLocal.has(tr.id)) continue;
        nextLive.add(tr.id);
        incomingLive.set(tr.id, tr);
      }
    }

    const targets = targetCoordsRef.current;
    const rendered = renderedCoordsRef.current;
    const latched = latchedRef.current;
    let needsAnim = false;

    for (const [id, tr] of incomingLive) {
      latched.delete(id);
      const nextTarget: TransformCoords = {
        x: tr.x,
        y: tr.y,
        ...(typeof tr.width === 'number' ? { width: tr.width } : {}),
        ...(typeof tr.height === 'number' ? { height: tr.height } : {}),
      };
      targets.set(id, nextTarget);
      const prev = rendered.get(id);
      if (
        reduceMotion ||
        !prev ||
        Math.hypot(nextTarget.x - prev.x, nextTarget.y - prev.y) > SNAP_DISTANCE_PX
      ) {
        const snapped = { x: nextTarget.x, y: nextTarget.y };
        rendered.set(id, snapped);
        const node = nodeRefs.current.get(id);
        if (node) applyNodeTransform(node, snapped);
      } else if (Math.hypot(nextTarget.x - prev.x, nextTarget.y - prev.y) > STOP_EPSILON_PX) {
        needsAnim = true;
      } else {
        const node = nodeRefs.current.get(id);
        if (node) applyNodeTransform(node, nextTarget);
      }
    }

    for (const oldId of prevLive) {
      if (!nextLive.has(oldId)) {
        const lastTarget = targets.get(oldId);
        const currentEl = elementsRef.current.get(oldId);
        if (lastTarget && currentEl) {
          latched.set(oldId, {
            coords: lastTarget,
            settledVersion: currentEl.version,
            expiresAt: now + LATCH_HOLD_MS,
          });
        }
      }
    }
    liveActiveIdsRef.current = nextLive;

    const isRemoteChange = store.getLastChangeSource() === 'remote';
    const nextVersions = new Map<string, number>();

    for (const [id, el] of elements) {
      nextVersions.set(id, el.version);
      if (activeLocal.has(id) || nextLive.has(id)) continue;
      const latch = latched.get(id);
      if (latch) {
        const settled =
          latch.settledVersion !== null && el.version !== latch.settledVersion;
        if (!settled && latch.expiresAt > now) {
          targets.set(id, latch.coords);
          continue;
        }
        latched.delete(id);
      }

      const prevVersion = lastElementVersionRef.current.get(id);
      const prevRendered = rendered.get(id);
      const durableTarget: TransformCoords = { x: el.x, y: el.y };
      const moved =
        prevRendered !== undefined &&
        Math.hypot(durableTarget.x - prevRendered.x, durableTarget.y - prevRendered.y) >
          STOP_EPSILON_PX;

      if (
        !isRemoteChange ||
        reduceMotion ||
        prevVersion === undefined ||
        !prevRendered ||
        Math.hypot(durableTarget.x - prevRendered.x, durableTarget.y - prevRendered.y) >
          SNAP_DISTANCE_PX
      ) {
        targets.set(id, durableTarget);
        rendered.set(id, { x: el.x, y: el.y });
        const node = nodeRefs.current.get(id);
        if (node) applyNodeTransform(node, durableTarget);
      } else if (moved) {
        targets.set(id, durableTarget);
        needsAnim = true;
      }
    }

    lastElementVersionRef.current = nextVersions;
    for (const id of Array.from(targets.keys())) {
      if (!elements.has(id)) {
        targets.delete(id);
        rendered.delete(id);
        latched.delete(id);
      }
    }

    if (latched.size > 0 && latchTimerRef.current === null) {
      latchTimerRef.current = setTimeout(() => {
        latchTimerRef.current = null;
        const currNow = Date.now();
        let anyReleased = false;
        for (const [id, latch] of latchedRef.current) {
          if (latch.expiresAt <= currNow) {
            latchedRef.current.delete(id);
            const el = elementsRef.current.get(id);
            if (el && !store.getActiveLocalIds().has(id)) {
              targetCoordsRef.current.set(id, { x: el.x, y: el.y });
              anyReleased = true;
            }
          }
        }
        if (anyReleased) ensureLoop();
      }, LATCH_HOLD_MS + 10);
    }

    if (needsAnim) {
      ensureLoop();
    }
  }, [collaborators, elements, ensureLoop, store]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (latchTimerRef.current !== null) {
        clearTimeout(latchTimerRef.current);
        latchTimerRef.current = null;
      }
    };
  }, []);

  const effectiveElements = useMemo((): ReadonlyMap<string, CanvasElement> => {
    if (!boundOverlay || boundOverlay.size === 0) return elements;
    const next = new Map(elements);
    for (const [id, coords] of boundOverlay) {
      const el = next.get(id);
      if (el) {
        next.set(id, { ...el, x: coords.x, y: coords.y });
      }
    }
    return next;
  }, [boundOverlay, elements]);

  return { registerNodeRef, effectiveElements };
}
