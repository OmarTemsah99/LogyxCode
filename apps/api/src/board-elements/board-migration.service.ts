import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import type {
  FokeraRecord,
  ThoughtBubbleRecord,
  ThoughtsBoardRecord,
} from '../thoughts-board/thoughts-board.service.js';

export interface LegacyRedString {
  readonly id?: string;
  readonly fromFokeraId?: string;
  readonly toFokeraId?: string;
  readonly color?: string;
}

export function flattenFokeraContentToText(content: unknown): string {
  if (!content) return '';
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    const lines: string[] = [];
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      const inline = (block as { content?: unknown }).content;
      if (typeof inline === 'string') {
        lines.push(inline);
      } else if (Array.isArray(inline)) {
        const text = inline
          .map((item) =>
            item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string'
              ? (item as { text: string }).text
              : '',
          )
          .join('');
        if (text) lines.push(text);
      }
    }
    return lines.join('\n').trim();
  }
  return '';
}

function buildContainerRow(
  bubble: ThoughtBubbleRecord,
  boardId: string,
  seq: number,
  validBubbleIds: ReadonlySet<string>,
) {
  const parentId =
    bubble.thoughtBubbleId && validBubbleIds.has(bubble.thoughtBubbleId)
      ? bubble.thoughtBubbleId
      : null;
  const stroke = bubble.color || '#10b981';
  const index = `a${seq.toString(36).padStart(4, '0')}`;
  return {
    id: bubble.id,
    thoughtsBoardId: boardId,
    type: 'container',
    parentId,
    index,
    version: 1,
    versionNonce: seq,
    seq,
    isDeleted: false,
    data: {
      x: bubble.positionX,
      y: bubble.positionY,
      width: bubble.width,
      height: bubble.height,
      angle: 0,
      locked: false,
      seed: seq * 101,
      label: bubble.label || 'Thought Bubble',
      collapsed: false,
      expandedSize: { width: bubble.width, height: bubble.height },
      style: {
        stroke,
        fill: '#10b981',
        strokeWidth: 2,
        strokeStyle: 'dashed',
        roughness: 1.35,
        opacity: 1,
        fontFamily: "'Caveat', cursive, sans-serif",
        fontSize: 20,
        textAlign: 'left',
      },
      meta: { bubbleId: bubble.id },
    },
  };
}

function buildCardRow(
  fokera: FokeraRecord,
  boardId: string,
  seq: number,
  validBubbleIds: ReadonlySet<string>,
) {
  const elementId = fokera.elementId || `card-${fokera.id}`;
  const parentId =
    fokera.thoughtBubbleId && validBubbleIds.has(fokera.thoughtBubbleId)
      ? fokera.thoughtBubbleId
      : null;
  const index = `a${seq.toString(36).padStart(4, '0')}`;
  return {
    elementId,
    fokeraId: fokera.id,
    row: {
      id: elementId,
      thoughtsBoardId: boardId,
      type: 'card',
      parentId,
      index,
      version: 1,
      versionNonce: seq,
      seq,
      isDeleted: false,
      data: {
        x: fokera.positionX,
        y: fokera.positionY,
        width: fokera.width,
        height: fokera.height,
        angle: 0,
        locked: false,
        seed: seq * 137,
        title: fokera.name || 'Untitled Fokera',
        text: flattenFokeraContentToText(fokera.content),
        style: {
          stroke: fokera.color || '#f8fafc',
          fill: 'rgba(30, 41, 59, 0.92)',
          strokeWidth: 2,
          strokeStyle: 'solid',
          roughness: 1.35,
          opacity: 1,
          fontFamily: "'Caveat', cursive, sans-serif",
          fontSize: 20,
          textAlign: 'left',
        },
        meta: { fokeraId: fokera.id },
      },
    },
  };
}

function buildArrowRow(
  str: LegacyRedString,
  boardId: string,
  seq: number,
  fokeraToElementMap: ReadonlyMap<string, { id: string; x: number; y: number }>,
) {
  if (!str.fromFokeraId || !str.toFokeraId) return null;
  const fromEl = fokeraToElementMap.get(str.fromFokeraId);
  const toEl = fokeraToElementMap.get(str.toFokeraId);
  if (!fromEl || !toEl) return null;

  const dx = toEl.x - fromEl.x;
  const dy = toEl.y - fromEl.y;
  const index = `a${seq.toString(36).padStart(4, '0')}`;
  return {
    id: str.id || `arrow-${fromEl.id}-${toEl.id}`,
    thoughtsBoardId: boardId,
    type: 'arrow',
    parentId: null,
    index,
    version: 1,
    versionNonce: seq,
    seq,
    isDeleted: false,
    data: {
      x: fromEl.x,
      y: fromEl.y,
      width: Math.max(1, Math.abs(dx)),
      height: Math.max(1, Math.abs(dy)),
      angle: 0,
      locked: false,
      seed: seq * 173,
      points: [
        { x: 0, y: 0 },
        { x: dx, y: dy },
      ],
      controlPoint: null,
      startBinding: { elementId: fromEl.id, focus: 0, gap: 6 },
      endBinding: { elementId: toEl.id, focus: 0, gap: 6 },
      style: {
        stroke: str.color || '#f8fafc',
        fill: 'transparent',
        strokeWidth: 2.5,
        strokeStyle: 'solid',
        roughness: 1.35,
        opacity: 1,
        fontFamily: "'Caveat', cursive, sans-serif",
        fontSize: 20,
        textAlign: 'left',
      },
      meta: {},
    },
  };
}

@Injectable()
export class BoardMigrationService {
  constructor(private readonly prisma8: Prisma8Service) {}

  async ensureBoardMigrated(board: ThoughtsBoardRecord): Promise<void> {
    if ((board.engineVersion ?? 1) >= 2) return;

    const bubbles = (await this.prisma8.orm.public.ThoughtBubble.where({
      thoughtsBoardId: board.id,
    }).all()) as unknown as ThoughtBubbleRecord[];
    const fokeras = (await this.prisma8.orm.public.Fokera.where({
      thoughtsBoardId: board.id,
    }).all()) as unknown as FokeraRecord[];
    const strings = Array.isArray(board.strings)
      ? (board.strings as LegacyRedString[])
      : [];

    const validBubbleIds = new Set(bubbles.map((b) => b.id));
    let seq = 0;

    const containerRows = bubbles.map((b) =>
      buildContainerRow(b, board.id, ++seq, validBubbleIds),
    );
    const cardEntries = fokeras.map((f) =>
      buildCardRow(f, board.id, ++seq, validBubbleIds),
    );
    const fokeraMap = new Map(
      fokeras.map((f, idx) => [
        f.id,
        { id: cardEntries[idx]!.elementId, x: f.positionX, y: f.positionY },
      ]),
    );
    const arrowRows = strings
      .map((s) => buildArrowRow(s, board.id, ++seq, fokeraMap))
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const allRows = [
      ...containerRows,
      ...cardEntries.map((c) => c.row),
      ...arrowRows,
    ];

    await (this.prisma8.client as unknown as {
      transaction: (cb: (tx: Prisma8Service) => Promise<void>) => Promise<void>;
    }).transaction(async (tx) => {
      if (allRows.length > 0) {
        await (tx.orm.public.BoardElement as unknown as {
          createAll: (rows: unknown[]) => Promise<unknown>;
        }).createAll(allRows);
      }
      for (const entry of cardEntries) {
        await tx.orm.public.Fokera.where({ id: entry.fokeraId }).updateFirst({
          elementId: entry.elementId,
        });
      }
      await tx.orm.public.ThoughtsBoard.where({ id: board.id }).updateFirst({
        engineVersion: 2,
        seq,
      });
    });
  }
}
