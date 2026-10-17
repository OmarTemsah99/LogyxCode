import type { Camera, CanvasElement, Size } from '../model/types.js';
import type { SceneStore } from '../store/sceneStore.js';
import { clamp, getElementBounds, MIN_ZOOM } from './math.js';

export type ZoomToFitMode = 'smart' | 'all' | 'selection';

export function computeZoomToFitCamera(
  elements: readonly CanvasElement[],
  viewport: Size,
  padding = 64,
  maxZoom = 1.5,
): Camera {
  if (elements.length === 0 || viewport.width <= 0 || viewport.height <= 0) {
    return { scrollX: 0, scrollY: 0, zoom: 1 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    if (el.isDeleted) continue;
    const bounds = getElementBounds(el);
    if (bounds.x < minX) minX = bounds.x;
    if (bounds.y < minY) minY = bounds.y;
    if (bounds.x + bounds.width > maxX) maxX = bounds.x + bounds.width;
    if (bounds.y + bounds.height > maxY) maxY = bounds.y + bounds.height;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { scrollX: 0, scrollY: 0, zoom: 1 };
  }

  const contentWidth = Math.max(1, maxX - minX);
  const contentHeight = Math.max(1, maxY - minY);
  const availWidth = Math.max(64, viewport.width - padding * 2);
  const availHeight = Math.max(64, viewport.height - padding * 2);

  const rawZoom = Math.min(availWidth / contentWidth, availHeight / contentHeight);
  const zoom = Number(clamp(rawZoom, MIN_ZOOM, maxZoom).toFixed(2));
  const centerX = minX + contentWidth / 2;
  const centerY = minY + contentHeight / 2;

  return {
    zoom,
    scrollX: Math.round(viewport.width / 2 - centerX * zoom),
    scrollY: Math.round(viewport.height / 2 - centerY * zoom),
  };
}

export function zoomStoreToFit(
  store: SceneStore,
  viewport: Size,
  mode: ZoomToFitMode = 'smart',
): boolean {
  const { visibleElements, selectedIds } = store.getState();
  const selectedElements = visibleElements.filter((el) => selectedIds.has(el.id));

  const targets =
    mode === 'selection'
      ? selectedElements
      : mode === 'smart' && selectedElements.length > 0
        ? selectedElements
        : visibleElements;

  if (targets.length === 0) {
    if (mode === 'selection') return false;
    store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 });
    return true;
  }

  store.setCamera(computeZoomToFitCamera(targets, viewport));
  return true;
}
