import { getElementBounds } from '../geometry/math.js';
import { getSubtreeIds } from '../hierarchy/hierarchy.js';
import {
  resolveThemeStrokeColor,
  SCENE_SCHEMA_VERSION,
  type Bounds,
  type Camera,
  type CanvasElement,
  type CanvasTheme,
  type SceneSnapshot,
} from '../model/types.js';
import { resolveLinearGeometry } from '../render/arrowPaths.js';
import {
  getStrokeDasharray,
  sketchDiamondPath,
  sketchEllipsePath,
  sketchFreehandPath,
  sketchRectPath,
} from '../render/rough.js';

function computeSceneBounds(
  elements: readonly CanvasElement[],
  byId: ReadonlyMap<string, CanvasElement>,
): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    if (el.isDeleted) continue;
    if (el.type === 'arrow' || el.type === 'line') {
      const geom = resolveLinearGeometry(el, byId);
      if (geom) {
        for (const pt of geom.worldPoints) {
          if (pt.x < minX) minX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y > maxY) maxY = pt.y;
        }
        continue;
      }
    }
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export interface SceneExportJsonOptions {
  readonly camera?: Camera;
  readonly selectedIds?: ReadonlySet<string>;
}

export interface SceneExportSvgOptions {
  readonly theme?: CanvasTheme;
  readonly backgroundColor?: string;
  readonly padding?: number;
  readonly selectedIds?: ReadonlySet<string>;
}

export interface SceneExportPngOptions extends SceneExportSvgOptions {
  readonly scale?: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Decision D6: Export always projects collapsed containers as expanded
 * (`collapsed: false`, restoring `expandedSize` dimensions) so all nested
 * bubbles, cards, shapes, and connectors are included in the exported output.
 */
export function expandAllContainersForExport(
  elements: readonly CanvasElement[],
  selectedIds?: ReadonlySet<string>,
): readonly CanvasElement[] {
  const active = elements.filter((el) => !el.isDeleted);
  const byId = new Map<string, CanvasElement>(active.map((el) => [el.id, el]));

  let allowedIds: Set<string> | null = null;
  if (selectedIds && selectedIds.size > 0) {
    allowedIds = new Set<string>(selectedIds);
    for (const id of selectedIds) {
      for (const descId of getSubtreeIds(byId, id)) {
        allowedIds.add(descId);
      }
    }
  }

  return active
    .filter((el) => !allowedIds || allowedIds.has(el.id))
    .map((el): CanvasElement => {
      if (el.type === 'container' && el.collapsed) {
        return {
          ...el,
          collapsed: false,
          width: el.expandedSize?.width ?? el.width,
          height: el.expandedSize?.height ?? el.height,
        };
      }
      return el;
    })
    .sort((a, b) => a.index.localeCompare(b.index));
}

export function exportSceneToJson(
  elements: readonly CanvasElement[],
  options: SceneExportJsonOptions = {},
): string {
  const expanded = expandAllContainersForExport(elements, options.selectedIds);
  const snapshot: SceneSnapshot = {
    schemaVersion: SCENE_SCHEMA_VERSION,
    camera: options.camera ?? { scrollX: 0, scrollY: 0, zoom: 1 },
    elements: expanded,
  };
  return JSON.stringify(snapshot, null, 2);
}

export function parseSceneFromJson(rawJson: string): SceneSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON format for canvas scene');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Canvas scene JSON must be an object');
  }
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.elements)) {
    throw new Error('Canvas scene JSON is missing an "elements" array');
  }
  const rawCam =
    obj.camera && typeof obj.camera === 'object'
      ? (obj.camera as Record<string, unknown>)
      : {};
  const camera: Camera = {
    scrollX: typeof rawCam.scrollX === 'number' ? rawCam.scrollX : 0,
    scrollY: typeof rawCam.scrollY === 'number' ? rawCam.scrollY : 0,
    zoom: typeof rawCam.zoom === 'number' && rawCam.zoom > 0 ? rawCam.zoom : 1,
  };
  const elements = obj.elements.filter(
    (item): item is CanvasElement =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).id === 'string' &&
          typeof (item as Record<string, unknown>).type === 'string',
      ),
  );
  return {
    schemaVersion:
      typeof obj.schemaVersion === 'number'
        ? obj.schemaVersion
        : SCENE_SCHEMA_VERSION,
    camera,
    elements,
  };
}

function renderShapeElementSvg(
  el: CanvasElement,
  theme: CanvasTheme,
): string {
  const stroke = resolveThemeStrokeColor(el.style.stroke, theme);
  const fill =
    el.style.fill && el.style.fill !== 'transparent' ? el.style.fill : 'none';
  const dash = getStrokeDasharray(el.style.strokeStyle, el.style.strokeWidth);
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';

  if (el.type === 'draw') {
    const worldPts = el.points.map((pt) => ({ x: el.x + pt.x, y: el.y + pt.y }));
    const d = sketchFreehandPath(worldPts);
    return `<path d="${d}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`;
  }

  if (el.type === 'text') {
    if (!el.text.trim()) return '';
    const ty = el.y + el.style.fontSize;
    return `<text x="${el.x.toFixed(1)}" y="${ty.toFixed(1)}" fill="${escapeXml(stroke)}" font-family="Caveat, cursive, sans-serif" font-size="${el.style.fontSize}">${escapeXml(el.text)}</text>`;
  }

  const paths =
    el.type === 'diamond'
      ? sketchDiamondPath(el.width, el.height, el.seed, el.style.roughness)
      : el.type === 'ellipse'
        ? sketchEllipsePath(el.width, el.height, el.seed, el.style.roughness)
        : sketchRectPath(
            el.width,
            el.height,
            el.seed,
            el.style.roughness,
            el.type === 'card' || el.type === 'container' ? 10 : el.style.roundness,
          );

  const label =
    el.type === 'card'
      ? el.title || el.text
      : el.type === 'container'
        ? el.label
        : el.type === 'rect' || el.type === 'diamond' || el.type === 'ellipse'
          ? (el.label ?? '')
          : '';

  const textMarkup = label
    ? `<text x="${(el.width / 2).toFixed(1)}" y="${(el.type === 'container' ? 24 : el.height / 2 + 6).toFixed(1)}" text-anchor="middle" fill="${escapeXml(stroke)}" font-family="Caveat, cursive, sans-serif" font-size="${el.style.fontSize}">${escapeXml(label)}</text>`
    : '';

  return `<g transform="translate(${el.x.toFixed(1)} ${el.y.toFixed(1)})">` +
    (fill !== 'none' && paths.fillPath
      ? `<path d="${paths.fillPath}" fill="${escapeXml(fill)}" stroke="none" />`
      : '') +
    `<path d="${paths.strokePath}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round"${dashAttr} />` +
    textMarkup +
    `</g>`;
}

export function exportSceneToSvg(
  elements: readonly CanvasElement[],
  options: SceneExportSvgOptions = {},
): string {
  const theme: CanvasTheme = options.theme ?? 'dark';
  const padding = options.padding ?? 32;
  const bg =
    options.backgroundColor ?? (theme === 'dark' ? '#0b0f19' : '#ffffff');
  const expanded = expandAllContainersForExport(elements, options.selectedIds);
  const byId = new Map<string, CanvasElement>(expanded.map((el) => [el.id, el]));

  const bounds = computeSceneBounds(expanded, byId) ?? {
    x: 0,
    y: 0,
    width: 640,
    height: 400,
  };
  const vx = bounds.x - padding;
  const vy = bounds.y - padding;
  const vw = Math.max(100, bounds.width + padding * 2);
  const vh = Math.max(100, bounds.height + padding * 2);

  const parts: string[] = [];
  for (const el of expanded) {
    if (el.type === 'arrow' || el.type === 'line') {
      const geom = resolveLinearGeometry(el, byId);
      if (!geom) continue;
      const stroke = resolveThemeStrokeColor(el.style.stroke, theme);
      const dash = getStrokeDasharray(el.style.strokeStyle, el.style.strokeWidth);
      const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
      parts.push(
        `<path d="${geom.strokePath}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round"${dashAttr} />`,
      );
      if (geom.endArrowhead) {
        parts.push(
          `<path d="${geom.endArrowhead.strokePath}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${el.style.strokeWidth}" stroke-linecap="round" />`,
        );
      }
    } else {
      const nodeSvg = renderShapeElementSvg(el, theme);
      if (nodeSvg) parts.push(nodeSvg);
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" width="${Math.round(vw)}" height="${Math.round(vh)}">` +
    `<rect x="${vx.toFixed(1)}" y="${vy.toFixed(1)}" width="${vw.toFixed(1)}" height="${vh.toFixed(1)}" fill="${escapeXml(bg)}" />` +
    parts.join('') +
    `</svg>`
  );
}

export function getSceneExportDimensions(
  elements: readonly CanvasElement[],
  options: SceneExportSvgOptions = {},
): { readonly width: number; readonly height: number } {
  const padding = options.padding ?? 32;
  const expanded = expandAllContainersForExport(elements, options.selectedIds);
  const byId = new Map<string, CanvasElement>(expanded.map((el) => [el.id, el]));
  const bounds = computeSceneBounds(expanded, byId) ?? {
    x: 0,
    y: 0,
    width: 640,
    height: 400,
  };
  return {
    width: Math.max(100, Math.round(bounds.width + padding * 2)),
    height: Math.max(100, Math.round(bounds.height + padding * 2)),
  };
}

export async function exportSceneToPng(
  elements: readonly CanvasElement[],
  options: SceneExportPngOptions = {},
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('exportSceneToPng requires a browser DOM environment');
  }
  const scale = Math.max(1, Math.min(4, options.scale ?? 2));
  const svgString = exportSceneToSvg(elements, options);
  const { width, height } = getSceneExportDimensions(elements, options);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D rendering context for PNG export');
  }

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve();
    };
    img.onerror = () => {
      reject(new Error('Failed to rasterize SVG scene for PNG export'));
    };
    img.src = svgDataUrl;
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode canvas scene as PNG blob'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function copyScenePngToClipboard(
  elements: readonly CanvasElement[],
  options: SceneExportPngOptions = {},
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  const blob = await exportSceneToPng(elements, options);
  await navigator.clipboard.write([
    new ClipboardItem({ 'image/png': blob }),
  ]);
  return true;
}
