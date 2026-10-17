import {
  addPoints,
  computeBezierControlPointForMidpoint,
  getElementBounds,
  getElementCenter,
  getElementSidePoint,
  getShapeBorderIntersection,
  isBoundsContainedIn,
  midpointBetween,
} from '../geometry/math.js';
import type { ArrowElement, CanvasElement, ContainerElement, Point } from '../model/types.js';
import { compareFractionalIndex } from '../ordering/fractionalIndex.js';

export interface SubtreeSummary {
  readonly directChildCount: number;
  readonly totalDescendantCount: number;
  readonly cardCount: number;
  readonly nestedContainerCount: number;
}

export interface ResolvedArrowEndpoints {
  readonly startPoint: Point;
  readonly endPoint: Point;
  readonly curveMidpoint: Point;
  readonly bezierControlPoint: Point;
  readonly startElementId: string | null;
  readonly endElementId: string | null;
  readonly isStartProxied: boolean;
  readonly isEndProxied: boolean;
}

export function buildChildrenMap(
  elements: ReadonlyMap<string, CanvasElement>,
): Map<string, CanvasElement[]> {
  const map = new Map<string, CanvasElement[]>();
  for (const el of elements.values()) {
    if (el.isDeleted || !el.parentId) continue;
    const list = map.get(el.parentId) ?? [];
    list.push(el);
    map.set(el.parentId, list);
  }
  return map;
}

export function canSetParent(
  elements: ReadonlyMap<string, CanvasElement>,
  elementId: string,
  candidateParentId: string | null,
): boolean {
  if (candidateParentId === null) return true;
  if (elementId === candidateParentId) return false;

  const parent = elements.get(candidateParentId);
  if (!parent || parent.isDeleted) {
    return false;
  }
  const child = elements.get(elementId);
  const isShapeParentForText =
    child?.type === 'text' &&
    (parent.type === 'rect' || parent.type === 'ellipse' || parent.type === 'diamond');
  if (parent.type !== 'container' && !isShapeParentForText) {
    return false;
  }

  let cursor: string | null = parent.parentId;
  let guard = 0;
  while (cursor !== null && guard < 1024) {
    if (cursor === elementId) return false;
    cursor = elements.get(cursor)?.parentId ?? null;
    guard += 1;
  }
  return true;
}

export function getSubtreeIds(
  elements: ReadonlyMap<string, CanvasElement>,
  rootId: string,
): string[] {
  const childrenMap = buildChildrenMap(elements);
  const result: string[] = [];
  const queue: string[] = [...(childrenMap.get(rootId)?.map((c) => c.id) ?? [])];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    result.push(currentId);
    const children = childrenMap.get(currentId);
    if (children) {
      for (const child of children) {
        queue.push(child.id);
      }
    }
  }
  return result;
}

export function getSubtreeSummary(
  elements: ReadonlyMap<string, CanvasElement>,
  containerId: string,
): SubtreeSummary {
  const childrenMap = buildChildrenMap(elements);
  const directChildren = childrenMap.get(containerId) ?? [];
  const allDescendantIds = getSubtreeIds(elements, containerId);

  let cardCount = 0;
  let nestedContainerCount = 0;
  for (const id of allDescendantIds) {
    const el = elements.get(id);
    if (!el || el.isDeleted) continue;
    if (el.type === 'card') cardCount += 1;
    if (el.type === 'container') nestedContainerCount += 1;
  }

  return {
    directChildCount: directChildren.length,
    totalDescendantCount: allDescendantIds.length,
    cardCount,
    nestedContainerCount,
  };
}

export function findOutermostCollapsedAncestor(
  elements: ReadonlyMap<string, CanvasElement>,
  elementId: string,
): ContainerElement | null {
  let current = elements.get(elementId);
  let collapsedAncestor: ContainerElement | null = null;
  let guard = 0;

  while (current?.parentId && guard < 1024) {
    const parent = elements.get(current.parentId);
    if (!parent || parent.isDeleted) break;
    if (parent.type === 'container' && parent.collapsed) {
      collapsedAncestor = parent;
    }
    current = parent;
    guard += 1;
  }
  return collapsedAncestor;
}

export function isElementHiddenByCollapse(
  elements: ReadonlyMap<string, CanvasElement>,
  elementId: string,
): boolean {
  return findOutermostCollapsedAncestor(elements, elementId) !== null;
}

export function projectVisibleElements(
  elements: ReadonlyMap<string, CanvasElement>,
  options?: { readonly expandAll?: boolean },
): CanvasElement[] {
  const expandAll = options?.expandAll ?? false;
  const visible: CanvasElement[] = [];

  for (const el of elements.values()) {
    if (el.isDeleted) continue;
    if (!expandAll && isElementHiddenByCollapse(elements, el.id)) {
      continue;
    }
    visible.push(el);
  }

  visible.sort((a, b) => compareFractionalIndex(a.index, b.index));
  return visible;
}

export function resolveArrowEndpoints(
  arrow: ArrowElement,
  elements: ReadonlyMap<string, CanvasElement>,
  options?: { readonly expandAll?: boolean },
): ResolvedArrowEndpoints | null {
  const expandAll = options?.expandAll ?? false;
  const rawStartPoint: Point =
    arrow.points[0] !== undefined
      ? { x: arrow.x + arrow.points[0].x, y: arrow.y + arrow.points[0].y }
      : { x: arrow.x, y: arrow.y };
  const lastPt = arrow.points[arrow.points.length - 1];
  const rawEndPoint: Point =
    lastPt !== undefined
      ? { x: arrow.x + lastPt.x, y: arrow.y + lastPt.y }
      : { x: arrow.x + arrow.width, y: arrow.y + arrow.height };

  let startTarget: CanvasElement | null = null;
  let endTarget: CanvasElement | null = null;
  let isStartProxied = false;
  let isEndProxied = false;

  if (arrow.startBinding) {
    const bound = elements.get(arrow.startBinding.elementId);
    if (bound && !bound.isDeleted) {
      const proxy = expandAll ? null : findOutermostCollapsedAncestor(elements, bound.id);
      startTarget = proxy ?? bound;
      isStartProxied = proxy !== null;
    }
  }

  if (arrow.endBinding) {
    const bound = elements.get(arrow.endBinding.elementId);
    if (bound && !bound.isDeleted) {
      const proxy = expandAll ? null : findOutermostCollapsedAncestor(elements, bound.id);
      endTarget = proxy ?? bound;
      isEndProxied = proxy !== null;
    }
  }

  if (startTarget && endTarget && startTarget.id === endTarget.id) {
    return null;
  }

  const startCenter = startTarget
    ? getElementCenter(getElementBounds(startTarget))
    : rawStartPoint;
  const endCenter = endTarget
    ? getElementCenter(getElementBounds(endTarget))
    : rawEndPoint;

  const baseMid = midpointBetween(startCenter, endCenter);
  const customControlOffset = arrow.controlPoint ?? { x: 0, y: 0 };
  const aimPoint = addPoints(baseMid, customControlOffset);
  const firstWp = arrow.points.length > 2 ? { x: arrow.x + arrow.points[1]!.x, y: arrow.y + arrow.points[1]!.y } : null;
  const lastWp = arrow.points.length > 2 ? { x: arrow.x + arrow.points[arrow.points.length - 2]!.x, y: arrow.y + arrow.points[arrow.points.length - 2]!.y } : null;

  const startPoint = startTarget
    ? !isStartProxied && arrow.startBinding?.side
      ? getElementSidePoint(startTarget, arrow.startBinding.side, arrow.startBinding.gap)
      : getShapeBorderIntersection(startTarget, firstWp ?? (arrow.controlPoint ? aimPoint : endCenter))
    : rawStartPoint;
  const endPoint = endTarget
    ? !isEndProxied && arrow.endBinding?.side
      ? getElementSidePoint(endTarget, arrow.endBinding.side, arrow.endBinding.gap)
      : getShapeBorderIntersection(endTarget, lastWp ?? (arrow.controlPoint ? aimPoint : startCenter))
    : rawEndPoint;

  const chordMid = midpointBetween(startPoint, endPoint);
  const curveMidpoint = addPoints(chordMid, customControlOffset);
  const bezierControlPoint = computeBezierControlPointForMidpoint(
    startPoint,
    endPoint,
    curveMidpoint,
  );

  return {
    startPoint,
    endPoint,
    curveMidpoint,
    bezierControlPoint,
    startElementId: startTarget?.id ?? null,
    endElementId: endTarget?.id ?? null,
    isStartProxied,
    isEndProxied,
  };
}

export function findContainingContainer(
  elements: ReadonlyMap<string, CanvasElement>,
  target: CanvasElement,
): ContainerElement | null {
  if (target.type === 'arrow' || target.type === 'line' || target.type === 'draw') {
    return null;
  }
  const targetBounds = getElementBounds(target);
  let bestCandidate: ContainerElement | null = null;
  let smallestArea = Infinity;

  for (const el of elements.values()) {
    if (
      el.isDeleted ||
      el.type !== 'container' ||
      el.id === target.id ||
      el.collapsed ||
      isElementHiddenByCollapse(elements, el.id)
    ) {
      continue;
    }
    if (!canSetParent(elements, target.id, el.id)) continue;

    const bounds = getElementBounds(el);
    if (isBoundsContainedIn(targetBounds, bounds)) {
      const area = bounds.width * bounds.height;
      if (area < smallestArea) {
        smallestArea = area;
        bestCandidate = el;
      }
    }
  }
  return bestCandidate;
}
