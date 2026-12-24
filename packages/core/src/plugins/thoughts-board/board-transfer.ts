import type {
  BoardElementEntity,
  ThoughtsBoardEntity,
} from '../../domain/entities.js';
import type { CreateBoardElementRecordInput } from '../../ports/board-element.repository.js';
import type { CreateFokeraRecordInput } from '../../ports/fokera.repository.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import type { IdGeneratorPort } from '../../ports/runtime.port.js';

function readMetaString(
  data: Record<string, unknown>,
  key: 'fokeraId' | 'bubbleId',
): string {
  const meta = data.meta;
  if (!meta || typeof meta !== 'object') {
    return '';
  }
  const value = (meta as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

function matchesFilter(
  row: BoardElementEntity,
  filterIds: ReadonlySet<string>,
): boolean {
  if (filterIds.has(row.id)) {
    return true;
  }
  const fokeraId = readMetaString(row.data, 'fokeraId');
  if (fokeraId && filterIds.has(fokeraId)) {
    return true;
  }
  const bubbleId = readMetaString(row.data, 'bubbleId');
  return Boolean(bubbleId && filterIds.has(bubbleId));
}

function addDescendants(
  activeRows: readonly BoardElementEntity[],
  includedIds: Set<string>,
): void {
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
}

function addBoundArrows(
  activeRows: readonly BoardElementEntity[],
  includedIds: Set<string>,
): void {
  for (const row of activeRows) {
    if (row.type !== 'arrow' || includedIds.has(row.id)) {
      continue;
    }
    const startId = (row.data.startBinding as { elementId?: string } | null)?.elementId;
    const endId = (row.data.endBinding as { elementId?: string } | null)?.elementId;
    if (startId && endId && includedIds.has(startId) && includedIds.has(endId)) {
      includedIds.add(row.id);
    }
  }
}

function collectTransferSet(
  activeRows: readonly BoardElementEntity[],
  filterIds: ReadonlySet<string>,
): BoardElementEntity[] {
  if (filterIds.size === 0) {
    return [...activeRows];
  }
  const includedIds = new Set<string>();
  for (const row of activeRows) {
    if (matchesFilter(row, filterIds)) {
      includedIds.add(row.id);
    }
  }
  addDescendants(activeRows, includedIds);
  addBoundArrows(activeRows, includedIds);
  return activeRows.filter((row) => includedIds.has(row.id));
}

function sortElementsByHierarchy(
  rows: readonly BoardElementEntity[],
): BoardElementEntity[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const sorted: BoardElementEntity[] = [];

  const visit = (row: BoardElementEntity): void => {
    if (visited.has(row.id) || visiting.has(row.id)) {
      return;
    }
    visiting.add(row.id);
    const parent = row.parentId ? byId.get(row.parentId) : undefined;
    if (parent) {
      visit(parent);
    }
    visiting.delete(row.id);
    visited.add(row.id);
    sorted.push(row);
  };

  for (const row of rows) {
    visit(row);
  }
  return sorted;
}

function remapBinding(
  rawBinding: unknown,
  idMap: ReadonlyMap<string, string>,
): Record<string, unknown> | null {
  const binding = rawBinding as { elementId?: string } | null | undefined;
  const mappedId = binding?.elementId ? idMap.get(binding.elementId) : undefined;
  if (!binding || !mappedId) {
    return null;
  }
  return { ...binding, elementId: mappedId };
}

function remapElementData(
  row: BoardElementEntity,
  idMap: ReadonlyMap<string, string>,
  newFokeraId?: string,
): Record<string, unknown> {
  const baseData: Record<string, unknown> = { ...row.data };
  const baseMeta =
    baseData.meta && typeof baseData.meta === 'object'
      ? { ...(baseData.meta as Record<string, unknown>) }
      : {};
  if (newFokeraId) {
    baseMeta.fokeraId = newFokeraId;
  }
  if (row.type !== 'arrow') {
    return { ...baseData, meta: baseMeta };
  }
  return {
    ...baseData,
    meta: baseMeta,
    startBinding: remapBinding(baseData.startBinding, idMap),
    endBinding: remapBinding(baseData.endBinding, idMap),
  };
}

function buildMirroredFokeraInput(
  id: string,
  boardId: string,
  elementId: string,
  data: Record<string, unknown>,
): CreateFokeraRecordInput {
  const content =
    typeof data.text === 'string'
      ? data.text
      : typeof data.body === 'string'
        ? data.body
        : '';
  return {
    id,
    thoughtsBoardId: boardId,
    elementId,
    name: typeof data.title === 'string' ? data.title : 'Untitled Fokera',
    content,
    positionX: typeof data.x === 'number' ? data.x : 0,
    positionY: typeof data.y === 'number' ? data.y : 0,
    width: typeof data.width === 'number' ? data.width : 300,
    height: typeof data.height === 'number' ? data.height : 200,
  };
}

export async function transferPersonalBoardElements(
  repos: CoreRepositories,
  ids: IdGeneratorPort,
  personalBoard: ThoughtsBoardEntity,
  targetBoard: ThoughtsBoardEntity,
  userId: string,
  fokeraIds?: string[],
  bubbleIds?: string[],
): Promise<void> {
  const allRows = await repos.boardElements.listByBoard(personalBoard.id);
  const activeRows = allRows.filter((row) => !row.isDeleted);
  if (activeRows.length === 0) {
    return;
  }

  const filterIds = new Set<string>([...(fokeraIds ?? []), ...(bubbleIds ?? [])]);
  const toTransfer = sortElementsByHierarchy(
    collectTransferSet(activeRows, filterIds),
  );
  if (toTransfer.length === 0) {
    return;
  }

  const idMap = new Map<string, string>();
  for (const row of toTransfer) {
    idMap.set(row.id, ids.cuid());
  }

  let nextSeq = Number(targetBoard.seq ?? 0);
  const createdElements: CreateBoardElementRecordInput[] = [];
  const createdFokeras: CreateFokeraRecordInput[] = [];

  for (const row of toTransfer) {
    nextSeq += 1;
    const newId = idMap.get(row.id) ?? ids.cuid();
    const newFokeraId = row.type === 'card' ? ids.cuid() : undefined;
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
    });
    if (newFokeraId) {
      createdFokeras.push(
        buildMirroredFokeraInput(newFokeraId, targetBoard.id, newId, data),
      );
    }
  }

  await repos.boardElements.createMany(createdElements);
  if (createdFokeras.length > 0) {
    await repos.fokeras.createMany(createdFokeras);
  }
  for (const row of toTransfer) {
    await repos.fokeras.deleteByElementId(row.id);
    await repos.boardElements.deleteById(row.id);
  }
  await repos.thoughtsBoards.update(targetBoard.id, {
    seq: nextSeq,
    engineVersion: 2,
  });
}
