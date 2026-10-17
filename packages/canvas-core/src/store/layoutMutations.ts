import { getElementBounds } from '../geometry/math.js';
import type { ElementOp } from '../history/history.js';
import { createTextElement } from '../model/factories.js';
import {
  generateElementId,
  generateNonce,
  type CanvasElement,
  type ElementStyle,
  type Point,
  type TextElement,
} from '../model/types.js';
import { bumpElementVersion, computeMoveOps, getNextTopIndex } from './sceneMutations.js';

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';
export type DistributeMode = 'horizontal' | 'vertical';

export function isShapeSupportingBoundText(el: CanvasElement): boolean {
  return el.type === 'rect' || el.type === 'ellipse' || el.type === 'diamond';
}

export function createCenteredTextForShape(
  shape: CanvasElement,
  text = 'Centered text',
  defaultStyle?: Partial<ElementStyle>,
): TextElement {
  const fontSize = defaultStyle?.fontSize ?? shape.style.fontSize ?? 18;
  const width = Math.max(48, shape.width - 24);
  const height = Math.max(28, Math.round(fontSize * 1.6));
  const x = Math.round(shape.x + (shape.width - width) / 2);
  const y = Math.round(shape.y + (shape.height - height) / 2);
  return createTextElement({
    x,
    y,
    width,
    height,
    parentId: shape.id,
    text,
    style: {
      ...defaultStyle,
      stroke: defaultStyle?.stroke ?? shape.style.stroke,
      fontSize,
      textAlign: 'center',
    },
  });
}

export function computeRelatedResizeElements(
  initialElement: CanvasElement,
  resizedElement: CanvasElement,
  initialElements: ReadonlyMap<string, CanvasElement>,
): CanvasElement[] {
  const result: CanvasElement[] = [resizedElement];
  if (!isShapeSupportingBoundText(resizedElement)) {
    return result;
  }

  const scaleY = resizedElement.height / Math.max(1, initialElement.height);
  for (const candidate of initialElements.values()) {
    if (
      candidate.isDeleted ||
      candidate.parentId !== resizedElement.id ||
      candidate.type !== 'text'
    ) {
      continue;
    }
    const nextFontSize = Math.max(
      12,
      Math.min(64, Math.round(candidate.style.fontSize * scaleY)),
    );
    const nextWidth = Math.max(48, resizedElement.width - 24);
    const nextHeight = Math.max(28, Math.round(candidate.height * scaleY));
    const nextX = Math.round(resizedElement.x + (resizedElement.width - nextWidth) / 2);
    const nextY = Math.round(resizedElement.y + (resizedElement.height - nextHeight) / 2);
    result.push(
      bumpElementVersion<TextElement>(candidate, {
        x: nextX,
        y: nextY,
        width: nextWidth,
        height: nextHeight,
        style: {
          ...candidate.style,
          fontSize: nextFontSize,
        },
      }),
    );
  }
  return result;
}

export function computeAlignElementsOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
  mode: AlignMode,
): ElementOp[] {
  const targets = ids
    .map((id) => elements.get(id))
    .filter((el): el is CanvasElement => Boolean(el && !el.isDeleted && !el.locked));
  if (targets.length < 2) return [];

  const boundsList = targets.map((el) => ({ el, bounds: getElementBounds(el) }));
  const minX = Math.min(...boundsList.map((b) => b.bounds.x));
  const maxX = Math.max(...boundsList.map((b) => b.bounds.x + b.bounds.width));
  const minY = Math.min(...boundsList.map((b) => b.bounds.y));
  const maxY = Math.max(...boundsList.map((b) => b.bounds.y + b.bounds.height));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  const working = new Map(elements);
  const allOps: ElementOp[] = [];

  for (const { el, bounds } of boundsList) {
    let dx = 0;
    let dy = 0;
    if (mode === 'left') dx = Math.round(minX - bounds.x);
    else if (mode === 'center-x') dx = Math.round(centerX - (bounds.x + bounds.width / 2));
    else if (mode === 'right') dx = Math.round(maxX - (bounds.x + bounds.width));
    else if (mode === 'top') dy = Math.round(minY - bounds.y);
    else if (mode === 'center-y') dy = Math.round(centerY - (bounds.y + bounds.height / 2));
    else if (mode === 'bottom') dy = Math.round(maxY - (bounds.y + bounds.height));

    const moveOps = computeMoveOps(working, [el.id], { x: dx, y: dy });
    for (const op of moveOps) {
      working.set(op.elementId, op.after);
      allOps.push(op);
    }
  }
  return allOps;
}

export function computeDistributeElementsOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
  mode: DistributeMode,
): ElementOp[] {
  const targets = ids
    .map((id) => elements.get(id))
    .filter((el): el is CanvasElement => Boolean(el && !el.isDeleted && !el.locked));
  if (targets.length < 3) return [];

  const sorted = [...targets]
    .map((el) => ({ el, bounds: getElementBounds(el) }))
    .sort((a, b) =>
      mode === 'horizontal' ? a.bounds.x - b.bounds.x : a.bounds.y - b.bounds.y,
    );

  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const totalSpan =
    mode === 'horizontal'
      ? last.bounds.x + last.bounds.width - first.bounds.x
      : last.bounds.y + last.bounds.height - first.bounds.y;
  const occupied = sorted.reduce(
    (sum, item) =>
      sum + (mode === 'horizontal' ? item.bounds.width : item.bounds.height),
    0,
  );
  const gap = (totalSpan - occupied) / (sorted.length - 1);

  const working = new Map(elements);
  const allOps: ElementOp[] = [];
  let cursor = mode === 'horizontal' ? first.bounds.x : first.bounds.y;

  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i]!;
    if (i > 0 && i < sorted.length - 1) {
      const dx = mode === 'horizontal' ? Math.round(cursor - item.bounds.x) : 0;
      const dy = mode === 'vertical' ? Math.round(cursor - item.bounds.y) : 0;
      const moveOps = computeMoveOps(working, [item.el.id], { x: dx, y: dy });
      for (const op of moveOps) {
        working.set(op.elementId, op.after);
        allOps.push(op);
      }
    }
    cursor +=
      (mode === 'horizontal' ? item.bounds.width : item.bounds.height) + gap;
  }
  return allOps;
}

export function collectClipboardElements(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
): CanvasElement[] {
  const targetSet = new Set(ids);
  for (const id of ids) {
    for (const el of elements.values()) {
      if (!el.isDeleted && el.parentId === id) {
        targetSet.add(el.id);
      }
    }
  }
  const collected: CanvasElement[] = [];
  for (const id of targetSet) {
    const src = elements.get(id);
    if (src && !src.isDeleted) {
      collected.push(src);
    }
  }
  return collected;
}

function computePasteOffset(
  clipboard: readonly CanvasElement[],
  options?: { readonly offset?: Point; readonly targetWorldPoint?: Point },
): Point {
  if (!options?.targetWorldPoint) {
    return options?.offset ?? { x: 24, y: 24 };
  }
  const boundsList = clipboard.map((el) => getElementBounds(el));
  const minX = Math.min(...boundsList.map((b) => b.x));
  const maxX = Math.max(...boundsList.map((b) => b.x + b.width));
  const minY = Math.min(...boundsList.map((b) => b.y));
  const maxY = Math.max(...boundsList.map((b) => b.y + b.height));
  return {
    x: Math.round(options.targetWorldPoint.x - (minX + maxX) / 2),
    y: Math.round(options.targetWorldPoint.y - (minY + maxY) / 2),
  };
}

export function buildPastedElements(
  elements: ReadonlyMap<string, CanvasElement>,
  clipboard: readonly CanvasElement[],
  options?: { readonly offset?: Point; readonly targetWorldPoint?: Point },
): CanvasElement[] {
  if (clipboard.length === 0) return [];
  const offset = computePasteOffset(clipboard, options);
  const idRemap = new Map(clipboard.map((src) => [src.id, generateElementId()]));
  const working = new Map(elements);
  const clones: CanvasElement[] = [];

  for (const src of clipboard) {
    const newId = idRemap.get(src.id)!;
    const nextParentId = src.parentId
      ? (idRemap.get(src.parentId) ?? (elements.has(src.parentId) ? src.parentId : null))
      : null;
    const baseClone: CanvasElement = {
      ...src,
      id: newId,
      x: src.x + offset.x,
      y: src.y + offset.y,
      parentId: nextParentId,
      index: getNextTopIndex(working),
      version: 1,
      versionNonce: generateNonce(),
      updatedAt: Date.now(),
    };
    const clone: CanvasElement =
      baseClone.type === 'arrow'
        ? {
            ...baseClone,
            startBinding: baseClone.startBinding
              ? { ...baseClone.startBinding, elementId: idRemap.get(baseClone.startBinding.elementId) ?? baseClone.startBinding.elementId }
              : null,
            endBinding: baseClone.endBinding
              ? { ...baseClone.endBinding, elementId: idRemap.get(baseClone.endBinding.elementId) ?? baseClone.endBinding.elementId }
              : null,
          }
        : baseClone;
    working.set(newId, clone);
    clones.push(clone);
  }
  return clones;
}

export function buildDuplicatedElements(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
  offset: Point = { x: 24, y: 24 },
): CanvasElement[] {
  const clipboard = collectClipboardElements(elements, ids);
  return buildPastedElements(elements, clipboard, { offset });
}

