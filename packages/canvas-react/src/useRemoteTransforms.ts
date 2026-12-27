import {
  type CanvasElement,
  type CollaboratorPresence,
  type ElementLiveTransform,
  type SceneStore,
} from '@logyx/canvas-core';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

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
const LATCH_HOLD_MS = 1200;

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applySelectionTransforms(
  selectionNodes: Set<HTMLDivElement> | undefined,
  coords: TransformCoords,
): void {
  if (!selectionNodes || selectionNodes.size === 0) return;
  const transform = `translate3d(${coords.x - 4}px, ${coords.y - 4}px, 0)`;
  for (const selNode of selectionNodes) {
    if (!selNode.isConnected) {
      selectionNodes.delete(selNode);
      continue;
    }
    selNode.style.transform = transform;
    if (typeof coords.width === 'number') {
      selNode.style.width = `${coords.width + 8}px`;
    }
    if (typeof coords.height === 'number') {
      selNode.style.height = `${coords.height + 8}px`;
    }
  }
}

function applyElementCoords(
  elementId: string,
  coords: TransformCoords,
  nodeRefs: ReadonlyMap<string, HTMLDivElement>,
  selectionRefs: ReadonlyMap<string, Set<HTMLDivElement>>,
): void {
  const node = nodeRefs.get(elementId);
  if (node) {
    node.style.transform = `translate3d(${coords.x}px, ${coords.y}px, 0)`;
    if (typeof coords.width === 'number') {
      node.style.width = `${coords.width}px`;
    }
    if (typeof coords.height === 'number') {
      node.style.height = `${coords.height}px`;
    }
  }
  applySelectionTransforms(selectionRefs.get(elementId), coords);
}

function cloneCoords(coords: TransformCoords): TransformCoords {
  return {
    x: coords.x,
    y: coords.y,
    ...(typeof coords.width === 'number' ? { width: coords.width } : {}),
    ...(typeof coords.height === 'number' ? { height: coords.height } : {}),
  };
}

function hasCoordsDelta(prev: TransformCoords, next: TransformCoords): boolean {
  if (Math.hypot(next.x - prev.x, next.y - prev.y) > STOP_EPSILON_PX) {
    return true;
  }
  if (
    typeof next.width === 'number' &&
    Math.abs(next.width - (prev.width ?? next.width)) > STOP_EPSILON_PX
  ) {
    return true;
  }
  if (
    typeof next.height === 'number' &&
    Math.abs(next.height - (prev.height ?? next.height)) > STOP_EPSILON_PX
  ) {
    return true;
  }
  return false;
}

function stepScalar(current: number, target: number, alpha: number): {
  readonly value: number;
  readonly moving: boolean;
} {
  const delta = target - current;
  if (Math.abs(delta) <= STOP_EPSILON_PX) {
    return { value: target, moving: false };
  }
  return { value: current + delta * alpha, moving: true };
}

function stepCoords(
  current: TransformCoords,
  target: TransformCoords,
  alpha: number,
): { readonly moved: boolean; readonly animating: boolean } {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const dist = Math.hypot(dx, dy);
  let animating = false;
  if (dist <= STOP_EPSILON_PX) {
    current.x = target.x;
    current.y = target.y;
  } else {
    current.x += dx * alpha;
    current.y += dy * alpha;
    animating = true;
  }
  if (typeof target.width === 'number') {
    const res = stepScalar(current.width ?? target.width, target.width, alpha);
    current.width = res.value;
    animating = animating || res.moving;
  }
  if (typeof target.height === 'number') {
    const res = stepScalar(current.height ?? target.height, target.height, alpha);
    current.height = res.value;
    animating = animating || res.moving;
  }
  return { moved: dist > STOP_EPSILON_PX, animating };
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

function collectIncomingLiveTransforms(
  collaborators: readonly CollaboratorPresence[],
  activeLocal: ReadonlySet<string>,
): { readonly nextLive: Set<string>; readonly incomingLive: Map<string, ElementLiveTransform> } {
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
  return { nextLive, incomingLive };
}

function toTransformCoords(tr: ElementLiveTransform): TransformCoords {
  return {
    x: tr.x,
    y: tr.y,
    ...(typeof tr.width === 'number' ? { width: tr.width } : {}),
    ...(typeof tr.height === 'number' ? { height: tr.height } : {}),
  };
}

export interface UseRemoteTransformsResult {
  readonly registerNodeRef: (elementId: string) => (node: HTMLDivElement | null) => void;
  readonly registerSelectionRef: (elementId: string) => (node: HTMLDivElement | null) => void;
  readonly effectiveElements: ReadonlyMap<string, CanvasElement>;
}

export function useRemoteTransforms(
  store: SceneStore,
  elements: ReadonlyMap<string, CanvasElement>,
  collaborators: readonly CollaboratorPresence[],
): UseRemoteTransformsResult {
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const nodeRefCallbacksRef = useRef<Map<string, (node: HTMLDivElement | null) => void>>(new Map());
  const selectionRefs = useRef<Map<string, Set<HTMLDivElement>>>(new Map());
  const selectionRefCallbacksRef = useRef<Map<string, (node: HTMLDivElement | null) => void>>(
    new Map(),
  );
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

  const [boundOverlay, setBoundOverlay] = useState<ReadonlyMap<string, TransformCoords> | null>(
    null,
  );

  const registerNodeRef = useCallback(
    (elementId: string): ((node: HTMLDivElement | null) => void) => {
      const cached = nodeRefCallbacksRef.current.get(elementId);
      if (cached) return cached;
      const cb = (node: HTMLDivElement | null): void => {
        if (!node) {
          nodeRefs.current.delete(elementId);
          return;
        }
        nodeRefs.current.set(elementId, node);
        if (store.getActiveLocalIds().has(elementId)) return;
        const current =
          renderedCoordsRef.current.get(elementId) ??
          targetCoordsRef.current.get(elementId);
        if (current) {
          applyElementCoords(elementId, current, nodeRefs.current, selectionRefs.current);
        }
      };
      nodeRefCallbacksRef.current.set(elementId, cb);
      return cb;
    },
    [store],
  );

  const registerSelectionRef = useCallback(
    (elementId: string): ((node: HTMLDivElement | null) => void) => {
      const cached = selectionRefCallbacksRef.current.get(elementId);
      if (cached) return cached;
      const cb = (node: HTMLDivElement | null): void | (() => void) => {
        if (!node) return undefined;
        let nodes = selectionRefs.current.get(elementId);
        if (!nodes) {
          nodes = new Set<HTMLDivElement>();
          selectionRefs.current.set(elementId, nodes);
        }
        nodes.add(node);
        if (!store.getActiveLocalIds().has(elementId)) {
          const current =
            renderedCoordsRef.current.get(elementId) ??
            targetCoordsRef.current.get(elementId);
          if (current) {
            applySelectionTransforms(nodes, current);
          }
        }
        return () => {
          const set = selectionRefs.current.get(elementId);
          if (!set) return;
          set.delete(node);
          if (set.size === 0) {
            selectionRefs.current.delete(elementId);
          }
        };
      };
      selectionRefCallbacksRef.current.set(elementId, cb);
      return cb;
    },
    [store],
  );

  const ensureLoop = useCallback((): void => {
    if (
      rafIdRef.current !== null ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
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
        const current = rendered.get(id) ?? cloneCoords(target);
        const { moved, animating } = stepCoords(current, target, alpha);
        keepRunning = keepRunning || animating;
        rendered.set(id, current);
        applyElementCoords(id, current, nodeRefs.current, selectionRefs.current);
        if (boundIds.has(id) && (moved || liveActiveIdsRef.current.has(id))) {
          nextOverlay.set(id, cloneCoords(current));
        }
      }

      setBoundOverlay(nextOverlay.size > 0 ? nextOverlay : null);
      rafIdRef.current = keepRunning ? window.requestAnimationFrame(tick) : null;
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [store]);

  const scheduleLatchExpiry = useCallback((): void => {
    if (latchTimerRef.current !== null || latchedRef.current.size === 0) return;
    const now = Date.now();
    let earliest = Infinity;
    for (const latch of latchedRef.current.values()) {
      if (latch.expiresAt < earliest) earliest = latch.expiresAt;
    }
    const delayMs = Math.max(10, earliest - now + 10);
    latchTimerRef.current = setTimeout(() => {
      latchTimerRef.current = null;
      const currNow = Date.now();
      let anyReleased = false;
      for (const [id, latch] of latchedRef.current) {
        if (latch.expiresAt > currNow) continue;
        latchedRef.current.delete(id);
        const el = elementsRef.current.get(id);
        if (el && !store.getActiveLocalIds().has(id)) {
          targetCoordsRef.current.set(id, {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
          });
          anyReleased = true;
        }
      }
      if (anyReleased) ensureLoop();
      scheduleLatchExpiry();
    }, delayMs);
  }, [ensureLoop, store]);

  useIsomorphicLayoutEffect(() => {
    const activeLocal = store.getActiveLocalIds();
    for (const id of elements.keys()) {
      if (activeLocal.has(id)) continue;
      if (!liveActiveIdsRef.current.has(id) && !latchedRef.current.has(id)) continue;
      const current = renderedCoordsRef.current.get(id);
      if (current) {
        applyElementCoords(id, current, nodeRefs.current, selectionRefs.current);
      }
    }
  }, [elements, store]);

  useEffect(() => {
    const activeLocal = store.getActiveLocalIds();
    const reduceMotion = prefersReducedMotion();
    const now = Date.now();
    const prevLive = liveActiveIdsRef.current;
    const { nextLive, incomingLive } = collectIncomingLiveTransforms(collaborators, activeLocal);
    const targets = targetCoordsRef.current;
    const rendered = renderedCoordsRef.current;
    const latched = latchedRef.current;
    let needsAnim = false;

    for (const [id, tr] of incomingLive) {
      latched.delete(id);
      const nextTarget = toTransformCoords(tr);
      targets.set(id, nextTarget);
      const prev = rendered.get(id);
      const farJump =
        !prev || Math.hypot(nextTarget.x - prev.x, nextTarget.y - prev.y) > SNAP_DISTANCE_PX;
      if (reduceMotion || farJump) {
        const snapped = cloneCoords(nextTarget);
        rendered.set(id, snapped);
        applyElementCoords(id, snapped, nodeRefs.current, selectionRefs.current);
      } else if (hasCoordsDelta(prev, nextTarget)) {
        needsAnim = true;
      } else {
        rendered.set(id, cloneCoords(nextTarget));
        applyElementCoords(id, nextTarget, nodeRefs.current, selectionRefs.current);
      }
    }

    for (const oldId of prevLive) {
      if (nextLive.has(oldId)) continue;
      const lastTarget = targets.get(oldId);
      const currentEl = elementsRef.current.get(oldId);
      if (lastTarget && currentEl) {
        latched.set(oldId, {
          coords: cloneCoords(lastTarget),
          settledVersion: currentEl.version,
          expiresAt: now + LATCH_HOLD_MS,
        });
      }
    }
    liveActiveIdsRef.current = nextLive;

    const isRemoteChange = store.getLastChangeSource() === 'remote';
    const nextVersions = new Map<string, number>();

    for (const [id, el] of elements) {
      nextVersions.set(id, el.version);
      if (activeLocal.has(id)) {
        latched.delete(id);
        const localCoords: TransformCoords = {
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height,
        };
        rendered.set(id, localCoords);
        targets.set(id, localCoords);
        continue;
      }
      if (nextLive.has(id)) continue;

      const latch = latched.get(id);
      if (latch) {
        const settled = latch.settledVersion !== null && el.version !== latch.settledVersion;
        if (!settled && latch.expiresAt > now) {
          targets.set(id, latch.coords);
          continue;
        }
        latched.delete(id);
      }

      const prevVersion = lastElementVersionRef.current.get(id);
      const prevRendered = rendered.get(id);
      const durableTarget: TransformCoords = {
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
      };
      const farJump =
        !prevRendered ||
        Math.hypot(durableTarget.x - prevRendered.x, durableTarget.y - prevRendered.y) >
          SNAP_DISTANCE_PX;

      if (!isRemoteChange || reduceMotion || prevVersion === undefined || farJump) {
        targets.set(id, durableTarget);
        rendered.set(id, cloneCoords(durableTarget));
        applyElementCoords(id, durableTarget, nodeRefs.current, selectionRefs.current);
      } else if (hasCoordsDelta(prevRendered, durableTarget)) {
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
        nodeRefCallbacksRef.current.delete(id);
        selectionRefCallbacksRef.current.delete(id);
      }
    }

    scheduleLatchExpiry();
    if (needsAnim) ensureLoop();
  }, [collaborators, elements, ensureLoop, scheduleLatchExpiry, store]);

  useEffect(() => {
    return () => {
      if (
        rafIdRef.current !== null &&
        typeof window !== 'undefined' &&
        typeof window.cancelAnimationFrame === 'function'
      ) {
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

  return { registerNodeRef, registerSelectionRef, effectiveElements };
}
