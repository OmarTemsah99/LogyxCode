import {
  type ArrowBinding,
  type ArrowElement,
  type ArrowheadStyle,
  type ArrowRouting,
  type BaseElement,
  COMPACT_CONTAINER_SIZE,
  type ContainerElement,
  DEFAULT_CONTAINER_STYLE,
  DEFAULT_ELEMENT_STYLE,
  type DrawElement,
  type ElementStyle,
  type ElementType,
  generateElementId,
  generateNonce,
  hashStringToSeed,
  type LineElement,
  type Point,
  RED_STRING_STYLE,
  SCENE_SCHEMA_VERSION,
  type SceneSnapshot,
  type ShapeElement,
  type Size,
  type TextElement,
  type CardElement,
} from './types.js';


export interface CreateElementInit {
  readonly id?: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly angle?: number;
  readonly parentId?: string | null;
  readonly index?: string;
  readonly style?: Partial<ElementStyle>;
  readonly seed?: number;
  readonly locked?: boolean;
  readonly meta?: Readonly<Record<string, unknown>>;
}

function buildBase(
  type: ElementType,
  init: CreateElementInit,
  defaultWidth: number,
  defaultHeight: number,
): BaseElement {
  const id = init.id ?? generateElementId();
  return {
    id,
    type,
    x: init.x ?? 0,
    y: init.y ?? 0,
    width: init.width ?? defaultWidth,
    height: init.height ?? defaultHeight,
    angle: init.angle ?? 0,
    parentId: init.parentId ?? null,
    index: init.index ?? 'a0',
    style: { ...DEFAULT_ELEMENT_STYLE, ...init.style },
    seed: init.seed ?? hashStringToSeed(id),
    locked: init.locked ?? false,
    version: 1,
    versionNonce: generateNonce(),
    isDeleted: false,
    updatedAt: Date.now(),
    meta: init.meta ?? {},
  };
}

export function createShapeElement(
  type: 'rect' | 'ellipse' | 'diamond',
  init: CreateElementInit & { readonly label?: string },
): ShapeElement {
  return {
    ...buildBase(type, { ...init, style: { textAlign: 'center', ...init.style } }, 180, 120),
    type,
    label: init.label,
  };
}

export function createCardElement(
  init: CreateElementInit & { readonly title?: string; readonly text?: string },
): CardElement {
  return {
    ...buildBase('card', init, 300, 190),
    type: 'card',
    title: init.title ?? 'Untitled Fokera',
    text: init.text ?? '',
  };
}

export function createContainerElement(
  init: CreateElementInit & {
    readonly label?: string;
    readonly collapsed?: boolean;
    readonly expandedSize?: Size | null;
  },
): ContainerElement {
  const base = buildBase(
    'container',
    { ...init, style: { ...DEFAULT_CONTAINER_STYLE, ...init.style } },
    560,
    420,
  );
  const collapsed = init.collapsed ?? false;
  return {
    ...base,
    type: 'container',
    label: init.label ?? 'Thought Bubble',
    collapsed,
    width: collapsed ? COMPACT_CONTAINER_SIZE.width : base.width,
    height: collapsed ? COMPACT_CONTAINER_SIZE.height : base.height,
    expandedSize:
      init.expandedSize !== undefined
        ? init.expandedSize
        : collapsed
          ? { width: base.width, height: base.height }
          : null,
  };
}


export function createArrowElement(
  init: CreateElementInit & {
    readonly points: readonly Point[];
    readonly routing?: ArrowRouting;
    readonly startBinding?: ArrowBinding | null;
    readonly endBinding?: ArrowBinding | null;
    readonly startArrowhead?: ArrowheadStyle;
    readonly endArrowhead?: ArrowheadStyle;
    readonly controlPoint?: Point | null;
    readonly label?: string;
  },
): ArrowElement {
  return {
    ...buildBase('arrow', { ...init, style: { ...RED_STRING_STYLE, ...init.style } }, 100, 100),
    type: 'arrow',
    points: init.points,
    routing: init.routing ?? init.style?.routing ?? 'curved',
    startBinding: init.startBinding ?? null,
    endBinding: init.endBinding ?? null,
    startArrowhead: init.startArrowhead ?? init.style?.startArrowhead ?? 'none',
    endArrowhead: init.endArrowhead ?? init.style?.endArrowhead ?? 'arrow',
    controlPoint: init.controlPoint ?? null,
    label: init.label,
  };
}

export function createLineElement(
  init: CreateElementInit & {
    readonly points: readonly Point[];
    readonly routing?: ArrowRouting;
    readonly startArrowhead?: ArrowheadStyle;
    readonly endArrowhead?: ArrowheadStyle;
    readonly controlPoint?: Point | null;
  },
): LineElement {
  return {
    ...buildBase('line', init, 100, 100),
    type: 'line',
    points: init.points,
    routing: init.routing ?? init.style?.routing ?? 'straight',
    startArrowhead: init.startArrowhead ?? init.style?.startArrowhead ?? 'none',
    endArrowhead: init.endArrowhead ?? init.style?.endArrowhead ?? 'none',
    controlPoint: init.controlPoint ?? null,
  };
}

export function createDrawElement(
  init: CreateElementInit & {
    readonly points: readonly Point[];
    readonly pressures?: readonly number[];
  },
): DrawElement {
  return {
    ...buildBase('draw', { ...init, style: { ...DEFAULT_ELEMENT_STYLE, fill: 'transparent', ...init.style } }, 100, 100),
    type: 'draw',
    points: init.points,
    pressures: init.pressures,
  };
}

export function createTextElement(
  init: CreateElementInit & { readonly text: string },
): TextElement {
  return {
    ...buildBase('text', init, 180, 44),
    type: 'text',
    text: init.text,
  };
}

export function migrateSceneSnapshot(raw: Partial<SceneSnapshot>): SceneSnapshot {
  return {
    schemaVersion: SCENE_SCHEMA_VERSION,
    elements: Array.isArray(raw.elements) ? raw.elements : [],
    camera: raw.camera ?? { scrollX: 0, scrollY: 0, zoom: 1 },
  };
}
