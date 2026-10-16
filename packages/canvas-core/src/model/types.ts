export const SCENE_SCHEMA_VERSION = 1;

export type ElementType =
  | 'rect'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'draw'
  | 'text'
  | 'image'
  | 'card'
  | 'container';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type TextAlign = 'left' | 'center' | 'right';
export type ArrowRouting = 'straight' | 'curved' | 'elbow';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Camera {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly zoom: number;
}

export interface ElementStyle {
  readonly stroke: string;
  readonly fill: string;
  readonly strokeWidth: number;
  readonly strokeStyle: StrokeStyle;
  readonly roughness: number;
  readonly opacity: number;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly textAlign: TextAlign;
  readonly roundness: number;
}

export interface ArrowBinding {
  readonly elementId: string;
  readonly focus: number;
  readonly gap: number;
}

export interface BaseElement {
  readonly id: string;
  readonly type: ElementType | (string & {});
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
  readonly parentId: string | null;
  readonly index: string;
  readonly style: ElementStyle;
  readonly locked: boolean;
  readonly version: number;
  readonly versionNonce: number;
  readonly isDeleted: boolean;
  readonly updatedAt: number;
  readonly meta: Readonly<Record<string, unknown>>;
}

export interface ShapeElement extends BaseElement {
  readonly type: 'rect' | 'ellipse' | 'diamond';
  readonly label?: string;
}

export interface LineElement extends BaseElement {
  readonly type: 'line';
  readonly points: readonly Point[];
}

export interface ArrowElement extends BaseElement {
  readonly type: 'arrow';
  readonly points: readonly Point[];
  readonly routing: ArrowRouting;
  readonly startBinding: ArrowBinding | null;
  readonly endBinding: ArrowBinding | null;
  readonly label?: string;
}

export interface DrawElement extends BaseElement {
  readonly type: 'draw';
  readonly points: readonly Point[];
  readonly pressures?: readonly number[];
}

export interface TextElement extends BaseElement {
  readonly type: 'text';
  readonly text: string;
}

export interface CardElement extends BaseElement {
  readonly type: 'card';
  readonly title: string;
  readonly text: string;
}

export interface ContainerElement extends BaseElement {
  readonly type: 'container';
  readonly label: string;
  readonly collapsed: boolean;
  readonly expandedSize: Size | null;
}

export interface ImageElement extends BaseElement {
  readonly type: 'image';
  readonly assetId: string;
}

export type CanvasElement =
  | ShapeElement
  | LineElement
  | ArrowElement
  | DrawElement
  | TextElement
  | CardElement
  | ContainerElement
  | ImageElement;

export interface SceneSnapshot {
  readonly schemaVersion: number;
  readonly elements: readonly CanvasElement[];
  readonly camera: Camera;
}

export const DEFAULT_ELEMENT_STYLE: ElementStyle = {
  stroke: '#6155f5',
  fill: 'rgba(97, 85, 245, 0.08)',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0,
  opacity: 1,
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 15,
  textAlign: 'left',
  roundness: 12,
};

export const RED_STRING_STYLE: ElementStyle = {
  ...DEFAULT_ELEMENT_STYLE,
  stroke: '#ef4444',
  fill: 'transparent',
  strokeWidth: 2.5,
  roundness: 0,
};

export const COMPACT_CONTAINER_SIZE: Size = {
  width: 240,
  height: 64,
};

export function generateNonce(): number {
  return Math.floor(Math.random() * 2_147_483_647) + 1;
}

export function generateElementId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `el_${Date.now().toString(36)}_${generateNonce().toString(36)}`;
}

export interface CreateElementInit {
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly angle?: number;
  readonly parentId?: string | null;
  readonly index?: string;
  readonly style?: Partial<ElementStyle>;
  readonly locked?: boolean;
  readonly meta?: Readonly<Record<string, unknown>>;
}

function buildBase(
  type: ElementType,
  init: CreateElementInit,
  defaultWidth: number,
  defaultHeight: number,
): BaseElement {
  return {
    id: init.id ?? generateElementId(),
    type,
    x: init.x,
    y: init.y,
    width: init.width ?? defaultWidth,
    height: init.height ?? defaultHeight,
    angle: init.angle ?? 0,
    parentId: init.parentId ?? null,
    index: init.index ?? 'a0',
    style: { ...DEFAULT_ELEMENT_STYLE, ...init.style },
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
    ...buildBase(type, init, 180, 120),
    type,
    label: init.label,
  };
}

export function createCardElement(
  init: CreateElementInit & { readonly title?: string; readonly text?: string },
): CardElement {
  return {
    ...buildBase('card', init, 320, 220),
    type: 'card',
    title: init.title ?? 'Untitled Fokera',
    text: init.text ?? '',
  };
}

export function createContainerElement(
  init: CreateElementInit & {
    readonly label?: string;
    readonly collapsed?: boolean;
  },
): ContainerElement {
  const base = buildBase('container', init, 560, 420);
  const collapsed = init.collapsed ?? false;
  return {
    ...base,
    type: 'container',
    label: init.label ?? 'Thought Bubble',
    collapsed,
    width: collapsed ? COMPACT_CONTAINER_SIZE.width : base.width,
    height: collapsed ? COMPACT_CONTAINER_SIZE.height : base.height,
    expandedSize: collapsed ? { width: base.width, height: base.height } : null,
  };
}

export function createArrowElement(
  init: CreateElementInit & {
    readonly points: readonly Point[];
    readonly routing?: ArrowRouting;
    readonly startBinding?: ArrowBinding | null;
    readonly endBinding?: ArrowBinding | null;
    readonly label?: string;
  },
): ArrowElement {
  return {
    ...buildBase('arrow', { ...init, style: { ...RED_STRING_STYLE, ...init.style } }, 100, 100),
    type: 'arrow',
    points: init.points,
    routing: init.routing ?? 'curved',
    startBinding: init.startBinding ?? null,
    endBinding: init.endBinding ?? null,
    label: init.label,
  };
}

export function createTextElement(
  init: CreateElementInit & { readonly text: string },
): TextElement {
  return {
    ...buildBase('text', init, 160, 40),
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
