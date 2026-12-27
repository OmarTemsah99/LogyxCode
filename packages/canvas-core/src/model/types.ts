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

export type ToolType =
  | 'select'
  | 'lasso'
  | 'hand'
  | 'rect'
  | 'diamond'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'draw'
  | 'text'
  | 'card'
  | 'container'
  | 'eraser'
  | 'laser';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type TextAlign = 'left' | 'center' | 'right' | 'justify';
export type ArrowRouting = 'straight' | 'curved' | 'elbow';
export type ArrowheadStyle = 'none' | 'arrow' | 'triangle' | 'dot' | 'diamond' | 'bar';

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
  readonly routing?: ArrowRouting;
  readonly startArrowhead?: ArrowheadStyle;
  readonly endArrowhead?: ArrowheadStyle;
}

export type AnchorSide = 'top' | 'right' | 'bottom' | 'left';

export interface ArrowBinding {
  readonly elementId: string;
  readonly focus: number;
  readonly gap: number;
  readonly side?: AnchorSide;
}

export type FieldClockGroup = 'geom' | 'style' | 'text' | 'layout';
export type FieldClocks = Readonly<Partial<Record<FieldClockGroup, number>>>;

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
  readonly seed: number;
  readonly locked: boolean;
  readonly version: number;
  readonly versionNonce: number;
  readonly isDeleted: boolean;
  readonly updatedAt: number;
  readonly fieldClocks?: FieldClocks;
  readonly meta: Readonly<Record<string, unknown>>;
}

export interface ShapeElement extends BaseElement {
  readonly type: 'rect' | 'ellipse' | 'diamond';
  readonly label?: string;
}

export interface LineElement extends BaseElement {
  readonly type: 'line';
  readonly points: readonly Point[];
  readonly routing?: ArrowRouting;
  readonly startArrowhead?: ArrowheadStyle;
  readonly endArrowhead?: ArrowheadStyle;
  readonly controlPoint?: Point | null;
}

export interface ArrowElement extends BaseElement {
  readonly type: 'arrow';
  readonly points: readonly Point[];
  readonly routing: ArrowRouting;
  readonly startBinding: ArrowBinding | null;
  readonly endBinding: ArrowBinding | null;
  readonly startArrowhead?: ArrowheadStyle;
  readonly endArrowhead?: ArrowheadStyle;
  readonly controlPoint?: Point | null;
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

export type CanvasTheme = 'dark' | 'light';

export const DARK_THEME_STROKE = '#f8fafc';
export const LIGHT_THEME_STROKE = '#1e293b';
export const CONTAINER_DEFAULT_STROKE = '#10b981';
export const CONTAINER_DEFAULT_FILL = 'rgba(16, 185, 129, 0.08)';

export const HAND_DRAWN_FONT_FAMILY =
  'var(--font-hand-drawn), "Caveat", "Segoe Print", "Bradley Hand", cursive';

export const DEFAULT_ELEMENT_STYLE: ElementStyle = {
  stroke: DARK_THEME_STROKE,
  fill: 'transparent',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 1.4,
  opacity: 1,
  fontFamily: HAND_DRAWN_FONT_FAMILY,
  fontSize: 18,
  textAlign: 'left',
  roundness: 0,
};

export const RED_STRING_STYLE: ElementStyle = {
  ...DEFAULT_ELEMENT_STYLE,
  stroke: DARK_THEME_STROKE,
  fill: 'transparent',
  strokeWidth: 2.2,
  roughness: 1.2,
  roundness: 0,
};

export const DEFAULT_CONTAINER_STYLE: ElementStyle = {
  ...DEFAULT_ELEMENT_STYLE,
  stroke: CONTAINER_DEFAULT_STROKE,
  fill: CONTAINER_DEFAULT_FILL,
};

export function resolveThemeStrokeColor(stroke: string, theme: CanvasTheme): string {
  const lower = stroke.trim().toLowerCase();
  const isMonochrome =
    lower === '#f8fafc' ||
    lower === '#ffffff' ||
    lower === '#e2e8f0' ||
    lower === '#1e293b' ||
    lower === '#0f172a' ||
    lower === '#111827' ||
    lower === '#000000';
  if (!isMonochrome) return stroke;
  return theme === 'dark' ? DARK_THEME_STROKE : LIGHT_THEME_STROKE;
}

export const COMPACT_CONTAINER_SIZE: Size = {
  width: 360,
  height: 116,
};



export function generateNonce(): number {
  return Math.floor(Math.random() * 2_147_483_647) + 1;
}

export function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function generateElementId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `el_${Date.now().toString(36)}_${generateNonce().toString(36)}`;
}

export * from './factories.js';
