import type {
  FokeraEntity,
  RedStringRecord,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
} from '../../domain/entities.js';
import type { CreateBoardElementRecordInput } from '../../ports/board-element.repository.js';
import type { CoreRepositories, UnitOfWork } from '../../ports/persistence.port.js';
import type { IdGeneratorPort } from '../../ports/runtime.port.js';
import { flattenFokeraContentToText } from './board-helpers.js';

interface FokeraElementTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

interface CardBuildResult {
  readonly elementId: string;
  readonly fokeraId: string;
  readonly row: CreateBoardElementRecordInput;
}

function buildContainerRow(
  bubble: ThoughtBubbleEntity,
  boardId: string,
  seq: number,
  validBubbleIds: ReadonlySet<string>,
): CreateBoardElementRecordInput {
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
  fokera: FokeraEntity,
  boardId: string,
  seq: number,
  validBubbleIds: ReadonlySet<string>,
): CardBuildResult {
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
  str: Partial<RedStringRecord>,
  boardId: string,
  seq: number,
  fokeraToElementMap: ReadonlyMap<string, FokeraElementTarget>,
): CreateBoardElementRecordInput | null {
  if (!str.fromFokeraId || !str.toFokeraId) {
    return null;
  }
  const fromEl = fokeraToElementMap.get(str.fromFokeraId);
  const toEl = fokeraToElementMap.get(str.toFokeraId);
  if (!fromEl || !toEl) {
    return null;
  }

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

export async function ensureBoardMigrated(
  unitOfWork: UnitOfWork,
  repos: CoreRepositories,
  _ids: IdGeneratorPort,
  board: ThoughtsBoardEntity,
): Promise<void> {
  if ((board.engineVersion ?? 1) >= 2) {
    return;
  }

  const bubbles = await repos.thoughtBubbles.listByBoard(board.id);
  const fokeras = await repos.fokeras.listByBoard(board.id);
  const strings = Array.isArray(board.strings)
    ? (board.strings as Partial<RedStringRecord>[])
    : [];

  const validBubbleIds = new Set(bubbles.map((b) => b.id));
  let seq = 0;

  const containerRows = bubbles.map((b) =>
    buildContainerRow(b, board.id, ++seq, validBubbleIds),
  );
  const cardEntries = fokeras.map((f) =>
    buildCardRow(f, board.id, ++seq, validBubbleIds),
  );
  const fokeraMap = new Map<string, FokeraElementTarget>();
  for (let i = 0; i < fokeras.length; i += 1) {
    const fokera = fokeras[i];
    const card = cardEntries[i];
    if (fokera && card) {
      fokeraMap.set(fokera.id, {
        id: card.elementId,
        x: fokera.positionX,
        y: fokera.positionY,
      });
    }
  }

  const arrowRows: CreateBoardElementRecordInput[] = [];
  for (const str of strings) {
    const arrow = buildArrowRow(str, board.id, seq + 1, fokeraMap);
    if (arrow) {
      seq += 1;
      arrowRows.push(arrow);
    }
  }

  const allRows: CreateBoardElementRecordInput[] = [
    ...containerRows,
    ...cardEntries.map((c) => c.row),
    ...arrowRows,
  ];

  await unitOfWork.run(async (txRepos) => {
    if (allRows.length > 0) {
      await txRepos.boardElements.createMany(allRows);
    }
    for (const entry of cardEntries) {
      await txRepos.fokeras.update(entry.fokeraId, {
        elementId: entry.elementId,
      });
    }
    await txRepos.thoughtsBoards.update(board.id, {
      engineVersion: 2,
      seq,
    });
  });
}
