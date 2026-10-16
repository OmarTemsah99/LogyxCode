import type { AnchorSide, Bounds, Camera, CanvasElement, Point } from '../model/types.js';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 5.0;

export function addPoints(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function subtractPoints(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function midpointBetween(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function snapToGrid(value: number, gridSize: number): number {
  if (gridSize <= 0) return value;
  return Math.round(value / gridSize) * gridSize;
}

export function snapPointToGrid(point: Point, gridSize: number): Point {
  if (gridSize <= 0) return point;
  return {
    x: snapToGrid(point.x, gridSize),
    y: snapToGrid(point.y, gridSize),
  };
}

export function rotatePoint(point: Point, center: Point, angleRadians: number): Point {
  if (angleRadians === 0) return point;
  const cos = Math.cos(angleRadians);
  const sin = Math.sin(angleRadians);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function getElementBounds(element: CanvasElement): Bounds {
  if (
    (element.type === 'arrow' || element.type === 'line' || element.type === 'draw') &&
    element.points.length > 0
  ) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of element.points) {
      const wx = element.x + pt.x;
      const wy = element.y + pt.y;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }
  return {
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
  };
}

export function getElementCenter(bounds: Bounds): Point {
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}

export function isPointInBounds(
  point: Point,
  bounds: Bounds,
  angleRadians = 0,
  padding = 0,
): boolean {
  const local =
    angleRadians === 0
      ? point
      : rotatePoint(point, getElementCenter(bounds), -angleRadians);

  return (
    local.x >= bounds.x - padding &&
    local.x <= bounds.x + bounds.width + padding &&
    local.y >= bounds.y - padding &&
    local.y <= bounds.y + bounds.height + padding
  );
}

export function isBoundsContainedIn(inner: Bounds, outer: Bounds): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

export function doBoundsIntersect(a: Bounds, b: Bounds): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return distanceBetween(p, a);
  const t = clamp(
    ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2,
    0,
    1,
  );
  return distanceBetween(p, {
    x: a.x + t * (b.x - a.x),
    y: a.y + t * (b.y - a.y),
  });
}

export function computeBezierControlPointForMidpoint(
  start: Point,
  end: Point,
  curveMidpoint: Point,
): Point {
  return {
    x: 2 * curveMidpoint.x - 0.5 * (start.x + end.x),
    y: 2 * curveMidpoint.y - 0.5 * (start.y + end.y),
  };
}

export function evaluateQuadraticBezier(
  p0: Point,
  control: Point,
  p2: Point,
  t: number,
): Point {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * control.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * control.y + t * t * p2.y,
  };
}

export function distanceToQuadraticBezier(
  point: Point,
  p0: Point,
  control: Point,
  p2: Point,
  steps = 16,
): number {
  let minDistance = Infinity;
  let prev = p0;
  for (let i = 1; i <= steps; i += 1) {
    const next = evaluateQuadraticBezier(p0, control, p2, i / steps);
    const dist = distanceToSegment(point, prev, next);
    if (dist < minDistance) minDistance = dist;
    prev = next;
  }
  return minDistance;
}

export function screenToWorld(screenPoint: Point, camera: Camera): Point {
  return {
    x: (screenPoint.x - camera.scrollX) / camera.zoom,
    y: (screenPoint.y - camera.scrollY) / camera.zoom,
  };
}

export function worldToScreen(worldPoint: Point, camera: Camera): Point {
  return {
    x: worldPoint.x * camera.zoom + camera.scrollX,
    y: worldPoint.y * camera.zoom + camera.scrollY,
  };
}

export function zoomCameraAtPoint(
  camera: Camera,
  nextZoom: number,
  screenAnchor: Point,
): Camera {
  const clampedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  const worldBefore = screenToWorld(screenAnchor, camera);
  return {
    zoom: clampedZoom,
    scrollX: screenAnchor.x - worldBefore.x * clampedZoom,
    scrollY: screenAnchor.y - worldBefore.y * clampedZoom,
  };
}

export function getRectBorderIntersection(bounds: Bounds, toward: Point): Point {
  const center = getElementCenter(bounds);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  if (dx === 0 && dy === 0) {
    return { x: center.x, y: bounds.y };
  }
  const halfW = bounds.width / 2;
  const halfH = bounds.height / 2;
  const scaleX = halfW / Math.max(Math.abs(dx), 1e-6);
  const scaleY = halfH / Math.max(Math.abs(dy), 1e-6);
  const scale = Math.min(scaleX, scaleY);
  return {
    x: center.x + dx * scale,
    y: center.y + dy * scale,
  };
}

export function getShapeBorderIntersection(
  element: CanvasElement,
  toward: Point,
): Point {
  const bounds = getElementBounds(element);
  const center = getElementCenter(bounds);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  if (dx === 0 && dy === 0) {
    return { x: center.x, y: bounds.y };
  }

  const rx = Math.max(bounds.width / 2, 1);
  const ry = Math.max(bounds.height / 2, 1);

  if (element.type === 'ellipse') {
    const angle = Math.atan2(dy, dx);
    const denom = Math.hypot(ry * Math.cos(angle), rx * Math.sin(angle));
    const r = (rx * ry) / Math.max(denom, 1e-6);
    return {
      x: center.x + r * Math.cos(angle),
      y: center.y + r * Math.sin(angle),
    };
  }

  if (element.type === 'diamond') {
    const t = 1 / (Math.abs(dx) / rx + Math.abs(dy) / ry);
    return {
      x: center.x + dx * t,
      y: center.y + dy * t,
    };
  }

  return getRectBorderIntersection(bounds, toward);
}

export function getElementSidePoint(
  element: Pick<CanvasElement, 'x' | 'y' | 'width' | 'height'>,
  side: AnchorSide,
  gap = 0,
): Point {
  if (side === 'top') return { x: element.x + element.width / 2, y: element.y - gap };
  if (side === 'right') return { x: element.x + element.width + gap, y: element.y + element.height / 2 };
  if (side === 'bottom') return { x: element.x + element.width / 2, y: element.y + element.height + gap };
  return { x: element.x - gap, y: element.y + element.height / 2 };
}

export function getClosestElementSide(
  element: Pick<CanvasElement, 'x' | 'y' | 'width' | 'height'>,
  worldPoint: Point,
): AnchorSide {
  const sides: readonly AnchorSide[] = ['top', 'right', 'bottom', 'left'];
  let bestSide: AnchorSide = 'right';
  let bestDist = Infinity;
  for (const side of sides) {
    const pt = getElementSidePoint(element, side, 0);
    const dist = distanceBetween(worldPoint, pt);
    if (dist < bestDist) {
      bestDist = dist;
      bestSide = side;
    }
  }
  return bestSide;
}
