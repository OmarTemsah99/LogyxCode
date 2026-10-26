import { doBoundsIntersect, getElementBounds, screenToWorld } from '../geometry/math.js';
import { resolveArrowEndpoints } from '../hierarchy/hierarchy.js';
import type { Bounds, Camera, CanvasElement, Point, Size } from '../model/types.js';

function computePointsBounds(points: readonly Point[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function computeViewportWorldBounds(
  camera: Camera,
  viewport: Size,
  marginPx = 240,
): Bounds {
  const topLeft = screenToWorld({ x: -marginPx, y: -marginPx }, camera);
  const bottomRight = screenToWorld(
    { x: viewport.width + marginPx, y: viewport.height + marginPx },
    camera,
  );
  return {
    x: Math.min(topLeft.x, bottomRight.x),
    y: Math.min(topLeft.y, bottomRight.y),
    width: Math.abs(bottomRight.x - topLeft.x),
    height: Math.abs(bottomRight.y - topLeft.y),
  };
}

export function getElementRenderBounds(
  element: CanvasElement,
  allElements: ReadonlyMap<string, CanvasElement>,
): Bounds {
  if (element.type === 'arrow') {
    const resolved = resolveArrowEndpoints(element, allElements);
    if (resolved) {
      const midPts = element.points
        .slice(1, -1)
        .map((pt) => ({ x: element.x + pt.x, y: element.y + pt.y }));
      return computePointsBounds([
        resolved.startPoint,
        resolved.curveMidpoint,
        ...midPts,
        resolved.endPoint,
      ]);
    }
  }
  if (element.type === 'line' || element.type === 'draw') {
    if (element.points.length > 0) {
      return computePointsBounds(
        element.points.map((pt) => ({ x: element.x + pt.x, y: element.y + pt.y })),
      );
    }
  }
  return getElementBounds(element);
}

/**
 * Filters `visibleElements` to those whose world bounding box intersects
 * the current camera viewport (padded by `marginPx` in screen pixels),
 * while always retaining currently selected elements.
 */
export function cullElementsToViewport(
  visibleElements: readonly CanvasElement[],
  allElements: ReadonlyMap<string, CanvasElement>,
  camera: Camera,
  viewport: Size,
  selectedIds?: ReadonlySet<string>,
  marginPx = 240,
): readonly CanvasElement[] {
  if (visibleElements.length <= 60) {
    return visibleElements;
  }
  const viewBounds = computeViewportWorldBounds(camera, viewport, marginPx);
  return visibleElements.filter((el) => {
    if (selectedIds?.has(el.id)) return true;
    const elBounds = getElementRenderBounds(el, allElements);
    return doBoundsIntersect(elBounds, viewBounds);
  });
}
