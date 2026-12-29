import {
  resolveLinearGeometry,
  type ArrowElement,
  type CanvasElement,
  type CollaboratorPresence,
  type ElementLiveTransform,
  type LineElement,
  type PresenceStore,
  type SceneStore,
  type StyledArrowheadPaths,
} from '@logyx/canvas-core';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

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

interface TransformSample {
  readonly t: number;
  readonly coords: TransformCoords;
}

const SMOOTHING_RATE = 24;
const SNAP_DISTANCE_PX = 800;
const STOP_EPSILON_PX = 0.35;
const MIN_DT_SEC = 0.004;
const MAX_DT_SEC = 0.05;
const DEFAULT_LATCH_HOLD_MS = 1500;
const MIN_LATCH_HOLD_MS = 1500;
const MAX_LATCH_HOLD_MS = 4000;
const JITTER_BUFFER_MS = 55;
const MAX_SAMPLES = 12;

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function nowPerfMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function computeLatchHoldMs(getRttMs?: () => number | null): number {
  const rtt = getRttMs?.();
  if (typeof rtt !== 'number' || !Number.isFinite(rtt) || rtt <= 0) {
    return DEFAULT_LATCH_HOLD_MS;
  }
  return Math.max(MIN_LATCH_HOLD_MS, Math.min(MAX_LATCH_HOLD_MS, rtt * 3));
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

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpCoords(a: TransformCoords, b: TransformCoords, t: number): TransformCoords {
  const next: TransformCoords = {
    x: lerpNum(a.x, b.x, t),
    y: lerpNum(a.y, b.y, t),
  };
  if (typeof a.width === 'number' && typeof b.width === 'number') {
    next.width = lerpNum(a.width, b.width, t);
  } else if (typeof b.width === 'number') {
    next.width = b.width;
  }
  if (typeof a.height === 'number' && typeof b.height === 'number') {
    next.height = lerpNum(a.height, b.height, t);
  } else if (typeof b.height === 'number') {
    next.height = b.height;
  }
  return next;
}

function sampleBufferAt(
  buffer: readonly TransformSample[],
  renderTime: number,
): TransformCoords | null {
  if (buffer.length === 0) return null;
  if (buffer.length === 1) return cloneCoords(buffer[0]!.coords);
  const first = buffer[0]!;
  if (renderTime <= first.t) {
    return cloneCoords(first.coords);
  }
  const last = buffer[buffer.length - 1]!;
  if (renderTime >= last.t) {
    return cloneCoords(last.coords);
  }
  for (let i = 0; i < buffer.length - 1; i += 1) {
    const a = buffer[i]!;
    const b = buffer[i + 1]!;
    if (renderTime >= a.t && renderTime <= b.t) {
      const span = b.t - a.t;
      const ratio = span > 0 ? (renderTime - a.t) / span : 1;
      return lerpCoords(a.coords, b.coords, ratio);
    }
  }
  return cloneCoords(last.coords);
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

function collectBoundArrowsByEndpoint(
  elements: ReadonlyMap<string, CanvasElement>,
): Map<string, ArrowElement[]> {
  const map = new Map<string, ArrowElement[]>();
  const add = (endpointId: string, arrow: ArrowElement): void => {
    let list = map.get(endpointId);
    if (!list) {
      list = [];
      map.set(endpointId, list);
    }
    list.push(arrow);
  };
  for (const el of elements.values()) {
    if (el.isDeleted || el.type !== 'arrow') continue;
    const arrow = el as ArrowElement;
    if (arrow.startBinding?.elementId) add(arrow.startBinding.elementId, arrow);
    if (arrow.endBinding?.elementId) add(arrow.endBinding.elementId, arrow);
  }
  return map;
}

function updateArrowheadDom(
  svg: SVGSVGElement,
  testId: string,
  head: StyledArrowheadPaths | null,
): void {
  if (!head) return;
  const group = svg.querySelector(`[data-testid="${testId}"]`);
  if (!group) return;
  if (head.fillPath) {
    const fillNode = group.querySelector('[data-head-role="fill"]');
    if (fillNode) fillNode.setAttribute('d', head.fillPath);
  }
  const strokeNode = group.querySelector('[data-head-role="stroke"]');
  if (strokeNode) strokeNode.setAttribute('d', head.strokePath);
}

function updateBoundArrowsDom(
  svg: SVGSVGElement | null | undefined,
  affectedArrows: ReadonlySet<ArrowElement | LineElement>,
  baseElements: ReadonlyMap<string, CanvasElement>,
  renderedCoords: ReadonlyMap<string, TransformCoords>,
): void {
  if (!svg || affectedArrows.size === 0) return;
  const virtualMap = new Map<string, CanvasElement>(baseElements);
  for (const [id, coords] of renderedCoords) {
    const el = virtualMap.get(id);
    if (!el) continue;
    virtualMap.set(id, {
      ...el,
      x: coords.x,
      y: coords.y,
      ...(typeof coords.width === 'number' ? { width: coords.width } : {}),
      ...(typeof coords.height === 'number' ? { height: coords.height } : {}),
    });
  }
  for (const arrow of affectedArrows) {
    const geom = resolveLinearGeometry(arrow, virtualMap);
    if (!geom) continue;
    const isArrow = arrow.type === 'arrow';
    const prefix = isArrow ? 'arrow' : 'line';
    const group = svg.querySelector(
      isArrow ? `[data-arrow-id="${arrow.id}"]` : `[data-line-id="${arrow.id}"]`,
    );
    if (!group) continue;
    const hit = group.querySelector('[data-arrow-role="hit"]');
    if (hit) hit.setAttribute('d', geom.hitPath);
    const sel = group.querySelector('[data-arrow-role="selection"]');
    if (sel) sel.setAttribute('d', geom.strokePath);
    const stroke = group.querySelector('[data-arrow-role="stroke"]');
    if (stroke) stroke.setAttribute('d', geom.strokePath);
    updateArrowheadDom(svg, `${prefix}-start-arrowhead-${arrow.id}`, geom.startArrowhead);
    updateArrowheadDom(svg, `${prefix}-end-arrowhead-${arrow.id}`, geom.endArrowhead);
  }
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

export interface UseRemoteTransformsOptions {
  readonly presenceStore?: PresenceStore;
  readonly svgRef?: React.RefObject<SVGSVGElement | null>;
  readonly getRttMs?: () => number | null;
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
  options: UseRemoteTransformsOptions = {},
): UseRemoteTransformsResult {
  const { presenceStore, svgRef, getRttMs } = options;
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const nodeRefCallbacksRef = useRef<Map<string, (node: HTMLDivElement | null) => void>>(new Map());
  const selectionRefs = useRef<Map<string, Set<HTMLDivElement>>>(new Map());
  const selectionRefCallbacksRef = useRef<Map<string, (node: HTMLDivElement | null) => void>>(
    new Map(),
  );
  const targetCoordsRef = useRef<Map<string, TransformCoords>>(new Map());
  const renderedCoordsRef = useRef<Map<string, TransformCoords>>(new Map());
  const sampleBuffersRef = useRef<Map<string, TransformSample[]>>(new Map());
  const latchedRef = useRef<Map<string, LatchedTarget>>(new Map());
  const seenVersionOnLiveFrameRef = useRef<Map<string, number>>(new Map());
  const liveActiveIdsRef = useRef<Set<string>>(new Set());
  const lastElementVersionRef = useRef<Map<string, number>>(new Map());
  const rafIdRef = useRef<number | null>(null);
  const latchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const getRttMsRef = useRef(getRttMs);
  getRttMsRef.current = getRttMs;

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
      const renderTime = nowPerfMs() - (prefersReducedMotion() ? 0 : JITTER_BUFFER_MS);

      const targets = targetCoordsRef.current;
      const rendered = renderedCoordsRef.current;
      const buffers = sampleBuffersRef.current;
      const activeLocal = store.getActiveLocalIds();
      const boundArrows = collectBoundArrowsByEndpoint(elementsRef.current);
      const affectedArrows = new Set<ArrowElement | LineElement>();
      let keepRunning = false;

      for (const [id, fallbackTarget] of targets) {
        if (activeLocal.has(id)) {
          targets.delete(id);
          buffers.delete(id);
          continue;
        }
        const buf = liveActiveIdsRef.current.has(id) ? buffers.get(id) : undefined;
        let desired = fallbackTarget;
        let bufferPending = false;
        if (buf && buf.length > 0) {
          const sampled = sampleBufferAt(buf, renderTime);
          if (sampled) desired = sampled;
          if (buf[buf.length - 1]!.t > renderTime) bufferPending = true;
        }
        const current = rendered.get(id) ?? cloneCoords(desired);
        const { moved, animating } = stepCoords(current, desired, alpha);
        keepRunning = keepRunning || animating || bufferPending;
        rendered.set(id, current);
        applyElementCoords(id, current, nodeRefs.current, selectionRefs.current);
        if (moved || liveActiveIdsRef.current.has(id)) {
          const arrows = boundArrows.get(id);
          if (arrows) {
            for (const arrow of arrows) affectedArrows.add(arrow);
          }
        }
      }

      if (affectedArrows.size > 0) {
        updateBoundArrowsDom(svgRef?.current, affectedArrows, elementsRef.current, rendered);
      }

      rafIdRef.current = keepRunning ? window.requestAnimationFrame(tick) : null;
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [store, svgRef]);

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

  const applyCollaborators = useCallback(
    (incomingCollabs: readonly CollaboratorPresence[]): void => {
      const activeLocal = store.getActiveLocalIds();
      const reduceMotion = prefersReducedMotion();
      const now = Date.now();
      const sampleNow = nowPerfMs();
      const prevLive = liveActiveIdsRef.current;
      const { nextLive, incomingLive } = collectIncomingLiveTransforms(
        incomingCollabs,
        activeLocal,
      );
      const targets = targetCoordsRef.current;
      const rendered = renderedCoordsRef.current;
      const buffers = sampleBuffersRef.current;
      const latched = latchedRef.current;
      const seenVersions = seenVersionOnLiveFrameRef.current;
      const storeElements = store.getState().elements;
      const latchHoldMs = computeLatchHoldMs(getRttMsRef.current);
      let needsAnim = false;

      for (const [id, tr] of incomingLive) {
        const currentEl = storeElements.get(id);
        if (currentEl) seenVersions.set(id, currentEl.version);
        latched.delete(id);
        const nextTarget = toTransformCoords(tr);
        targets.set(id, nextTarget);
        let buf = buffers.get(id);
        if (!buf) {
          buf = [];
          buffers.set(id, buf);
        }
        const prevSample = buf[buf.length - 1];
        if (!prevSample || hasCoordsDelta(prevSample.coords, nextTarget)) {
          buf.push({ t: sampleNow, coords: cloneCoords(nextTarget) });
          if (buf.length > MAX_SAMPLES) buf.shift();
        }
        const prev = rendered.get(id);
        const farJump =
          !prev || Math.hypot(nextTarget.x - prev.x, nextTarget.y - prev.y) > SNAP_DISTANCE_PX;
        if (reduceMotion || farJump) {
          const snapped = cloneCoords(nextTarget);
          rendered.set(id, snapped);
          applyElementCoords(id, snapped, nodeRefs.current, selectionRefs.current);
        } else if (hasCoordsDelta(prev, nextTarget) || buf.length > 1) {
          needsAnim = true;
        } else {
          rendered.set(id, cloneCoords(nextTarget));
          applyElementCoords(id, nextTarget, nodeRefs.current, selectionRefs.current);
        }
      }

      for (const oldId of prevLive) {
        if (nextLive.has(oldId)) continue;
        buffers.delete(oldId);
        const seenVersion = seenVersions.get(oldId);
        seenVersions.delete(oldId);
        const lastTarget = targets.get(oldId);
        const currentEl = storeElements.get(oldId);
        // Only latch if durable boardOps has NOT arrived after the final live drag frame.
        if (
          lastTarget &&
          currentEl &&
          (seenVersion === undefined || currentEl.version <= seenVersion)
        ) {
          latched.set(oldId, {
            coords: cloneCoords(lastTarget),
            settledVersion: currentEl.version,
            expiresAt: now + latchHoldMs,
          });
        } else if (currentEl) {
          latched.delete(oldId);
          const durableTarget: TransformCoords = {
            x: currentEl.x,
            y: currentEl.y,
            width: currentEl.width,
            height: currentEl.height,
          };
          targets.set(oldId, durableTarget);
          const prevRendered = rendered.get(oldId);
          const farJump =
            !prevRendered ||
            Math.hypot(durableTarget.x - prevRendered.x, durableTarget.y - prevRendered.y) >
              SNAP_DISTANCE_PX;
          if (reduceMotion || farJump) {
            rendered.set(oldId, cloneCoords(durableTarget));
            applyElementCoords(oldId, durableTarget, nodeRefs.current, selectionRefs.current);
          } else if (hasCoordsDelta(prevRendered, durableTarget)) {
            needsAnim = true;
          }
        }
      }
      liveActiveIdsRef.current = nextLive;

      scheduleLatchExpiry();
      if (needsAnim) ensureLoop();
    },
    [ensureLoop, scheduleLatchExpiry, store],
  );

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
    const targets = targetCoordsRef.current;
    const rendered = renderedCoordsRef.current;
    const latched = latchedRef.current;
    const liveActive = liveActiveIdsRef.current;
    const remoteChangedIds = store.getLastRemoteChangedIds();
    const isRemoteFallback = store.getLastChangeSource() === 'remote';
    const nextVersions = new Map<string, number>();
    let needsAnim = false;

    for (const [id, el] of elements) {
      nextVersions.set(id, el.version);
      if (activeLocal.has(id)) {
        latched.delete(id);
        sampleBuffersRef.current.delete(id);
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
      if (liveActive.has(id)) continue;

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
      const shouldSmooth =
        remoteChangedIds.has(id) || (remoteChangedIds.size === 0 && isRemoteFallback);

      if (!shouldSmooth || reduceMotion || prevVersion === undefined || farJump) {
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
        sampleBuffersRef.current.delete(id);
        latched.delete(id);
        seenVersionOnLiveFrameRef.current.delete(id);
        nodeRefCallbacksRef.current.delete(id);
        selectionRefCallbacksRef.current.delete(id);
      }
    }

    scheduleLatchExpiry();
    if (needsAnim) ensureLoop();
  }, [elements, ensureLoop, scheduleLatchExpiry, store]);

  useEffect(() => {
    if (presenceStore) {
      applyCollaborators(presenceStore.getSnapshot());
      return presenceStore.subscribe(() => {
        applyCollaborators(presenceStore.getSnapshot());
      });
    }
    applyCollaborators(collaborators);
    return undefined;
  }, [applyCollaborators, collaborators, presenceStore]);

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

  return { registerNodeRef, registerSelectionRef, effectiveElements: elements };
}
