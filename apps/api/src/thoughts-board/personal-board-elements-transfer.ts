import { createId } from '@paralleldrive/cuid2';
import type { Prisma8Service } from '../prisma8.service.js';
import type { ThoughtsBoardRecord } from './thoughts-board.service.js';

interface RawBoardElementRow {
  readonly id: string;
  readonly thoughtsBoardId: string;
  readonly type: string;
  readonly parentId?: string | null;
  readonly index: string;
  readonly data?: Record<string, unknown> | null;
  readonly version: number;
  readonly versionNonce: number;
  readonly seq: number;
  readonly isDeleted: boolean;
  readonly createdById?: string | null;
}

function collectTransferSet(
  activeRows: readonly RawBoardElementRow[],
  filterIds: ReadonlySet<string>,
): RawBoardElementRow[] {
  if (filterIds.size === 0) return [...activeRows];

  const includedIds = new Set<string>();
  for (const row of activeRows) {
    const meta =
      row.data && typeof row.data.meta === 'object' && row.data.meta !== null
        ? (row.data.meta as Record<string, unknown>)
        : {};
    const fokeraId = typeof meta.fokeraId === 'string' ? meta.fokeraId : '';
    const bubbleId = typeof meta.bubbleId === 'string' ? meta.bubbleId : '';
    if (
      filterIds.has(row.id) ||
      (fokeraId && filterIds.has(fokeraId)) ||
      (bubbleId && filterIds.has(bubbleId))
    ) {
      includedIds.add(row.id);
    }
  }

  let added = true;
  while (added) {
    added = false;
    for (const row of activeRows) {
      if (row.parentId && includedIds.has(row.parentId) && !includedIds.has(row.id)) {
        includedIds.add(row.id);
        added = true;
      }
    }
  }

  for (const row of activeRows) {
    if (row.type !== 'arrow' || includedIds.has(row.id)) continue;
    const data = row.data ?? {};
    const startId = (data.startBinding as { elementId?: string } | null)?.elementId;
    const endId = (data.endBinding as { elementId?: string } | null)?.elementId;
    if (startId && endId && includedIds.has(startId) && includedIds.has(endId)) {
      includedIds.add(row.id);
    }
  }

  return activeRows.filter((r) => includedIds.has(r.id));
}

function sortElementsByHierarchy(rows: readonly RawBoardElementRow[]): RawBoardElementRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const visited = new Set<string>();
  const sorted: RawBoardElementRow[] = [];

  const visit = (row: RawBoardElementRow): void => {
    if (visited.has(row.id)) return;
    if (row.parentId && byId.has(row.parentId)) {
      visit(byId.get(row.parentId)!);
    }
    visited.add(row.id);
    sorted.push(row);
  };

  for (const row of rows) visit(row);
  return sorted;
}

function remapElementData(
  row: RawBoardElementRow,
  idMap: ReadonlyMap<string, string>,
  newFokeraId?: string,
): Record<string, unknown> {
  const baseData: Record<string, unknown> =
    row.data && typeof row.data === 'object' ? { ...row.data } : {};
  const baseMeta =
    baseData.meta && typeof baseData.meta === 'object'
      ? { ...(baseData.meta as Record<string, unknown>) }
      : {};
  if (newFokeraId) baseMeta.fokeraId = newFokeraId;

  if (row.type === 'arrow') {
    const startB = baseData.startBinding as { elementId?: string } | null | undefined;
    const endB = baseData.endBinding as { elementId?: string } | null | undefined;
    return {
      ...baseData,
      meta: baseMeta,
      startBinding:
        startB?.elementId && idMap.has(startB.elementId)
          ? { ...startB, elementId: idMap.get(startB.elementId) }
          : null,
      endBinding:
        endB?.elementId && idMap.has(endB.elementId)
          ? { ...endB, elementId: idMap.get(endB.elementId) }
          : null,
    };
  }
  return { ...baseData, meta: baseMeta };
}

export async function transferPersonalBoardElements(
  prisma8: Prisma8Service,
  personalBoard: ThoughtsBoardRecord,
  targetBoard: ThoughtsBoardRecord,
  userId: string,
  fokeraIds?: string[],
  bubbleIds?: string[],
): Promise<void> {
  const boardElementModel = (prisma8.orm.public as Record<string, unknown>).BoardElement as
    | {
        where: (filter: unknown) => {
          all: () => Promise<RawBoardElementRow[]>;
          deleteFirst: () => Promise<unknown>;
        };
        createAll: (rows: Record<string, unknown>[]) => Promise<unknown>;
      }
    | undefined;
  if (!boardElementModel) return;

  const allRows = (await boardElementModel
    .where({ thoughtsBoardId: personalBoard.id })
    .all()) ?? [];
  const activeRows = allRows.filter((r) => !r.isDeleted);
  if (activeRows.length === 0) return;

  const filterIds = new Set<string>([...(fokeraIds ?? []), ...(bubbleIds ?? [])]);
  const toTransfer = sortElementsByHierarchy(collectTransferSet(activeRows, filterIds));
  if (toTransfer.length === 0) return;

  const idMap = new Map<string, string>();
  for (const row of toTransfer) idMap.set(row.id, createId());

  let nextSeq = Number((targetBoard as Record<string, unknown>).seq ?? 0);
  const nowIso = new Date().toISOString();
  const createdElements: Record<string, unknown>[] = [];
  const createdFokeras: Record<string, unknown>[] = [];

  for (const row of toTransfer) {
    nextSeq += 1;
    const newId = idMap.get(row.id)!;
    const newFokeraId = row.type === 'card' ? createId() : undefined;
    const data = remapElementData(row, idMap, newFokeraId);
    createdElements.push({
      id: newId,
      thoughtsBoardId: targetBoard.id,
      type: row.type,
      parentId: row.parentId ? (idMap.get(row.parentId) ?? null) : null,
      index: `a${nextSeq.toString(36).padStart(4, '0')}`,
      data,
      version: 1,
      versionNonce: nextSeq,
      seq: nextSeq,
      isDeleted: false,
      createdById: userId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    if (newFokeraId) {
      createdFokeras.push({
        id: newFokeraId,
        thoughtsBoardId: targetBoard.id,
        elementId: newId,
        name: typeof data.title === 'string' ? data.title : 'Untitled Fokera',
        content:
          typeof data.text === 'string'
            ? data.text
            : typeof data.body === 'string'
              ? data.body
              : '',
        positionX: typeof data.x === 'number' ? data.x : 0,
        positionY: typeof data.y === 'number' ? data.y : 0,
        width: typeof data.width === 'number' ? data.width : 300,
        height: typeof data.height === 'number' ? data.height : 200,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  await boardElementModel.createAll(createdElements);
  if (createdFokeras.length > 0) {
    await (prisma8.orm.public.Fokera as unknown as { createAll: (r: unknown[]) => Promise<unknown> }).createAll(
      createdFokeras,
    );
  }
  for (const row of toTransfer) {
    await prisma8.orm.public.Fokera.where({ elementId: row.id }).deleteFirst();
    await boardElementModel.where({ id: row.id }).deleteFirst();
  }
  await prisma8.orm.public.ThoughtsBoard.where({ id: targetBoard.id }).updateFirst({
    seq: nextSeq,
    engineVersion: 2,
  } as never);
}
