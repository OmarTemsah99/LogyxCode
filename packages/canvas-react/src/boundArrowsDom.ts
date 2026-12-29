import {
  resolveLinearGeometry,
  type ArrowElement,
  type CanvasElement,
  type LineElement,
  type StyledArrowheadPaths,
} from '@logyx/canvas-core';

export interface TransformCoords {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

interface CachedArrowDom {
  readonly group: Element;
  readonly hit: Element | null;
  readonly selection: Element | null;
  readonly stroke: Element | null;
  readonly startFill: Element | null;
  readonly startStroke: Element | null;
  readonly endFill: Element | null;
  readonly endStroke: Element | null;
}

export function buildBoundArrowsByEndpoint(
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

function applyOverride(
  el: CanvasElement,
  coords: TransformCoords,
): CanvasElement {
  return {
    ...el,
    x: coords.x,
    y: coords.y,
    ...(typeof coords.width === 'number' ? { width: coords.width } : {}),
    ...(typeof coords.height === 'number' ? { height: coords.height } : {}),
  };
}

export function createOverlayElementsMap(
  base: ReadonlyMap<string, CanvasElement>,
  overrides: ReadonlyMap<string, TransformCoords>,
): ReadonlyMap<string, CanvasElement> {
  if (overrides.size === 0) return base;
  const resolve = (id: string): CanvasElement | undefined => {
    const el = base.get(id);
    if (!el) return undefined;
    const coords = overrides.get(id);
    return coords ? applyOverride(el, coords) : el;
  };
  const entries = function* (): MapIterator<[string, CanvasElement]> {
    for (const [id, el] of base.entries()) {
      const coords = overrides.get(id);
      yield [id, coords ? applyOverride(el, coords) : el];
    }
  };
  const values = function* (): MapIterator<CanvasElement> {
    for (const [, el] of entries()) {
      yield el;
    }
  };
  return {
    get size(): number {
      return base.size;
    },
    get: resolve,
    has: (key: string): boolean => base.has(key),
    keys: (): MapIterator<string> => base.keys(),
    values,
    entries,
    forEach(
      callbackfn: (
        value: CanvasElement,
        key: string,
        map: ReadonlyMap<string, CanvasElement>,
      ) => void,
      thisArg?: unknown,
    ): void {
      for (const [key, value] of entries()) {
        callbackfn.call(thisArg, value, key, this);
      }
    },
    [Symbol.iterator]: entries,
  };
}

function queryArrowDom(
  svg: SVGSVGElement,
  arrow: ArrowElement | LineElement,
): CachedArrowDom | null {
  const isArrow = arrow.type === 'arrow';
  const prefix = isArrow ? 'arrow' : 'line';
  const group = svg.querySelector(
    isArrow ? `[data-arrow-id="${arrow.id}"]` : `[data-line-id="${arrow.id}"]`,
  );
  if (!group) return null;
  const startGroup = svg.querySelector(
    `[data-testid="${prefix}-start-arrowhead-${arrow.id}"]`,
  );
  const endGroup = svg.querySelector(
    `[data-testid="${prefix}-end-arrowhead-${arrow.id}"]`,
  );
  return {
    group,
    hit: group.querySelector('[data-arrow-role="hit"]'),
    selection: group.querySelector('[data-arrow-role="selection"]'),
    stroke: group.querySelector('[data-arrow-role="stroke"]'),
    startFill: startGroup?.querySelector('[data-head-role="fill"]') ?? null,
    startStroke: startGroup?.querySelector('[data-head-role="stroke"]') ?? null,
    endFill: endGroup?.querySelector('[data-head-role="fill"]') ?? null,
    endStroke: endGroup?.querySelector('[data-head-role="stroke"]') ?? null,
  };
}

function applyHeadPaths(
  fillNode: Element | null,
  strokeNode: Element | null,
  head: StyledArrowheadPaths | null,
): void {
  if (!head) return;
  if (head.fillPath && fillNode) {
    fillNode.setAttribute('d', head.fillPath);
  }
  if (strokeNode) {
    strokeNode.setAttribute('d', head.strokePath);
  }
}

function queryLinearOrDrawGroup(svg: SVGSVGElement, id: string): Element | null {
  return (
    svg.querySelector(`[data-arrow-id="${id}"]`) ??
    svg.querySelector(`[data-line-id="${id}"]`) ??
    svg.querySelector(`[data-draw-id="${id}"]`)
  );
}

export class BoundArrowDomCache {
  private readonly arrows = new Map<string, CachedArrowDom>();
  private readonly translatedGroups = new Map<string, Element>();

  public update(
    svg: SVGSVGElement | null | undefined,
    affectedArrows: ReadonlySet<ArrowElement | LineElement>,
    baseElements: ReadonlyMap<string, CanvasElement>,
    overrides: ReadonlyMap<string, TransformCoords>,
  ): void {
    if (!svg || affectedArrows.size === 0) return;
    const overlayMap = createOverlayElementsMap(baseElements, overrides);
    for (const arrow of affectedArrows) {
      const geom = resolveLinearGeometry(arrow, overlayMap);
      if (!geom) continue;
      let cached = this.arrows.get(arrow.id);
      if (!cached || !cached.group.isConnected) {
        const queried = queryArrowDom(svg, arrow);
        if (!queried) {
          this.arrows.delete(arrow.id);
          continue;
        }
        cached = queried;
        this.arrows.set(arrow.id, cached);
      }
      cached.hit?.setAttribute('d', geom.hitPath);
      cached.selection?.setAttribute('d', geom.strokePath);
      cached.stroke?.setAttribute('d', geom.strokePath);
      applyHeadPaths(cached.startFill, cached.startStroke, geom.startArrowhead);
      applyHeadPaths(cached.endFill, cached.endStroke, geom.endArrowhead);
    }
  }

  public setTranslatedSvgGroups(
    svg: SVGSVGElement | null | undefined,
    ids: ReadonlySet<string>,
    dx: number,
    dy: number,
  ): void {
    if (!svg || ids.size === 0) return;
    const transform = `translate(${dx}, ${dy})`;
    for (const id of ids) {
      let group = this.translatedGroups.get(id);
      if (!group || !group.isConnected) {
        const found = queryLinearOrDrawGroup(svg, id);
        if (!found) {
          this.translatedGroups.delete(id);
          continue;
        }
        group = found;
        this.translatedGroups.set(id, group);
      }
      group.setAttribute('transform', transform);
    }
  }

  public clearTranslatedSvgGroups(
    svg: SVGSVGElement | null | undefined,
    ids: ReadonlySet<string>,
  ): void {
    if (ids.size === 0) return;
    for (const id of ids) {
      const group =
        this.translatedGroups.get(id) ??
        (svg ? queryLinearOrDrawGroup(svg, id) : null);
      if (group) {
        group.removeAttribute('transform');
      }
      this.translatedGroups.delete(id);
    }
  }

  public clear(): void {
    this.arrows.clear();
    this.translatedGroups.clear();
  }
}
