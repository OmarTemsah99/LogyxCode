import type {
  AnchorSide,
  ApplyOpsResult,
  ArrowBinding,
  ArrowRouting,
  CanvasElement,
  ElementStyle,
  FieldClockGroup,
  FieldClocks,
  PersistenceAdapter,
  Point,
  Size,
  StrokeStyle,
  SyncEnvelope,
  TextAlign,
} from '@logyx/canvas-core';
import {
  DEFAULT_CONTAINER_STYLE,
  DEFAULT_ELEMENT_STYLE,
  hashStringToSeed,
} from '@logyx/canvas-core';
import type {
  ApplyBoardOpsMutation,
  ApplyBoardOpsMutationVariables,
  BoardElementOpInput,
  BoardElementsQuery,
  BoardElementsQueryVariables,
} from '@/src/gql/graphql';

export type GqlBoardElementRow = BoardElementsQuery['boardElements'][number];

export type BoardElementsFetcher = (
  variables: BoardElementsQueryVariables,
) => Promise<BoardElementsQuery | null | undefined>;

export type ApplyBoardOpsExecutor = (
  variables: ApplyBoardOpsMutationVariables,
) => Promise<ApplyBoardOpsMutation | null | undefined>;

export interface GraphqlPersistenceAdapterOptions {
  readonly fetchElements: BoardElementsFetcher;
  readonly mutateOps: ApplyBoardOpsExecutor;
  readonly shareToken?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function readPoints(value: unknown, fallback: readonly Point[]): readonly Point[] {
  if (!Array.isArray(value)) return fallback;
  const pts: Point[] = [];
  for (const item of value) {
    if (isRecord(item)) {
      pts.push({ x: readNumber(item.x, 0), y: readNumber(item.y, 0) });
    }
  }
  return pts.length > 0 ? pts : fallback;
}

function readPointOrNull(value: unknown): Point | null {
  if (!isRecord(value)) return null;
  return { x: readNumber(value.x, 0), y: readNumber(value.y, 0) };
}

function readSizeOrNull(value: unknown): Size | null {
  if (!isRecord(value)) return null;
  return { width: readNumber(value.width, 360), height: readNumber(value.height, 240) };
}

function readAnchorSide(value: unknown): AnchorSide | undefined {
  return value === 'top' || value === 'right' || value === 'bottom' || value === 'left'
    ? value
    : undefined;
}

function readArrowBinding(value: unknown): ArrowBinding | null {
  if (!isRecord(value) || typeof value.elementId !== 'string') return null;
  const side = readAnchorSide(value.side);
  return {
    elementId: value.elementId,
    focus: readNumber(value.focus, 0),
    gap: readNumber(value.gap, 6),
    ...(side ? { side } : {}),
  };
}

function parseElementStyle(raw: unknown, type: string): ElementStyle {
  const isShape = type === 'rect' || type === 'diamond' || type === 'ellipse';
  const defaultAlign: TextAlign = isShape ? 'center' : 'left';
  const base = type === 'container' ? DEFAULT_CONTAINER_STYLE : { ...DEFAULT_ELEMENT_STYLE, textAlign: defaultAlign };
  if (!isRecord(raw)) return base;
  const strokeStyle: StrokeStyle =
    raw.strokeStyle === 'dashed' || raw.strokeStyle === 'dotted' ? raw.strokeStyle : 'solid';
  const textAlign: TextAlign =
    raw.textAlign === 'left' || raw.textAlign === 'center' || raw.textAlign === 'right' || raw.textAlign === 'justify'
      ? raw.textAlign
      : defaultAlign;
  return {
    stroke: readString(raw.stroke, base.stroke),
    fill: readString(raw.fill, base.fill),
    strokeWidth: readNumber(raw.strokeWidth, base.strokeWidth),
    strokeStyle,
    roughness: readNumber(raw.roughness, base.roughness),
    opacity: readNumber(raw.opacity, base.opacity),
    fontFamily: readString(raw.fontFamily, base.fontFamily),
    fontSize: readNumber(raw.fontSize, base.fontSize),
    textAlign,
    roundness: readNumber(raw.roundness, base.roundness),
  };
}

function parseTimestampMs(rawUpdatedAt: unknown, fallback: number): number {
  if (rawUpdatedAt instanceof Date) return rawUpdatedAt.getTime();
  if (typeof rawUpdatedAt === 'string' || typeof rawUpdatedAt === 'number') {
    const parsed = new Date(rawUpdatedAt).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function parseFieldClocks(raw: unknown): FieldClocks | undefined {
  if (!isRecord(raw)) return undefined;
  const groups: readonly FieldClockGroup[] = ['geom', 'style', 'text', 'layout'];
  const parsed: Partial<Record<FieldClockGroup, number>> = {};
  let found = false;
  for (const group of groups) {
    const val = raw[group];
    if (typeof val === 'number' && Number.isFinite(val)) {
      parsed[group] = val;
      found = true;
    }
  }
  return found ? parsed : undefined;
}

export function boardElementRowToCanvasElement(row: GqlBoardElementRow): CanvasElement {
  const data = isRecord(row.data) ? row.data : {};
  const fieldClocks = parseFieldClocks(data._fieldClocks);
  const base = {
    id: row.id,
    x: readNumber(data.x, 0),
    y: readNumber(data.y, 0),
    width: readNumber(data.width, 200),
    height: readNumber(data.height, 120),
    angle: readNumber(data.angle, 0),
    parentId: row.parentId ?? null,
    index: row.index,
    style: parseElementStyle(data.style, row.type),
    seed: readNumber(data.seed, hashStringToSeed(row.id)),
    locked: Boolean(data.locked),
    version: row.version,
    versionNonce: row.versionNonce,
    isDeleted: row.isDeleted,
    updatedAt: parseTimestampMs(row.updatedAt, readNumber(data.updatedAt, 0)),
    ...(fieldClocks ? { fieldClocks } : {}),
    meta: isRecord(data.meta) ? data.meta : {},
  };
  return buildTypedCanvasElement(row.type, base, data);
}

function buildTypedCanvasElement(
  type: string,
  base: Omit<CanvasElement, 'type'>,
  data: Record<string, unknown>,
): CanvasElement {
  switch (type) {
    case 'container':
      return {
        ...base,
        type: 'container',
        label: readString(data.label, 'Thought Bubble'),
        collapsed: Boolean(data.collapsed),
        expandedSize: readSizeOrNull(data.expandedSize),
      };
    case 'card':
      return {
        ...base,
        type: 'card',
        title: readString(data.title, 'Untitled Fokera'),
        text: readString(data.text, ''),
      };
    case 'arrow': {
      const routing: ArrowRouting =
        data.routing === 'straight' || data.routing === 'elbow' ? data.routing : 'curved';
      return {
        ...base,
        type: 'arrow',
        points: readPoints(data.points, [
          { x: 0, y: 0 },
          { x: base.width, y: base.height },
        ]),
        routing,
        startBinding: readArrowBinding(data.startBinding),
        endBinding: readArrowBinding(data.endBinding),
        controlPoint: readPointOrNull(data.controlPoint),
        ...(typeof data.label === 'string' ? { label: data.label } : {}),
      };
    }
    case 'line':
      return {
        ...base,
        type: 'line',
        points: readPoints(data.points, [
          { x: 0, y: 0 },
          { x: base.width, y: base.height },
        ]),
        controlPoint: readPointOrNull(data.controlPoint),
      };
    case 'draw':
      return { ...base, type: 'draw', points: readPoints(data.points, [{ x: 0, y: 0 }]) };
    case 'text':
      return { ...base, type: 'text', text: readString(data.text, '') };
    case 'image':
      return { ...base, type: 'image', assetId: readString(data.assetId, '') };
    case 'ellipse':
    case 'diamond':
    case 'rect':
    default: {
      const shapeType = type === 'ellipse' || type === 'diamond' ? type : 'rect';
      return {
        ...base,
        type: shapeType,
        ...(typeof data.label === 'string' ? { label: data.label } : {}),
      };
    }
  }
}

export function canvasElementToBoardElementOpInput(element: CanvasElement): BoardElementOpInput {
  const { id, type, parentId, index, version, versionNonce, isDeleted, fieldClocks, ...restData } = element;
  return {
    id,
    type,
    parentId: parentId ?? null,
    index,
    version,
    versionNonce,
    isDeleted,
    data: fieldClocks ? { ...restData, _fieldClocks: fieldClocks } : restData,
  };
}

export class GraphqlPersistenceAdapter implements PersistenceAdapter {
  private readonly fetchElements: BoardElementsFetcher;
  private readonly mutateOps: ApplyBoardOpsExecutor;
  private readonly shareToken?: string;

  public constructor(options: GraphqlPersistenceAdapterOptions) {
    this.fetchElements = options.fetchElements;
    this.mutateOps = options.mutateOps;
    this.shareToken = options.shareToken;
  }

  public async loadBoard(boardId: string, sinceSeq?: number): Promise<SyncEnvelope> {
    const response = await this.fetchElements({
      boardId,
      ...(typeof sinceSeq === 'number' ? { sinceSeq } : {}),
      ...(this.shareToken ? { shareToken: this.shareToken } : {}),
    });
    const rows = response?.boardElements ?? [];
    const elements = rows.map(boardElementRowToCanvasElement);
    const maxSeq = rows.reduce((max, r) => (r.seq > max ? r.seq : max), sinceSeq ?? 0);
    return { boardId, seq: maxSeq, elements };
  }

  public async applyOps(
    boardId: string,
    elements: readonly CanvasElement[],
    clientId?: string,
  ): Promise<ApplyOpsResult> {
    if (elements.length === 0) {
      return { seq: 0, acceptedIds: [], acceptedElements: [], rejectedElements: [] };
    }
    const ops = elements.map(canvasElementToBoardElementOpInput);
    const response = await this.mutateOps({
      boardId,
      ops,
      ...(clientId ? { clientId } : {}),
    });
    const result = response?.applyBoardOps;
    if (!result) {
      return { seq: 0, acceptedIds: [], acceptedElements: [], rejectedElements: [] };
    }
    const acceptedElements = result.accepted.map(boardElementRowToCanvasElement);
    return {
      seq: result.seq,
      acceptedIds: acceptedElements.map((el) => el.id),
      acceptedElements,
      rejectedElements: result.rejected.map(boardElementRowToCanvasElement),
    };
  }
}
