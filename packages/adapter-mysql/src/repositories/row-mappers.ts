import type {
  DocumentAuthorSummary,
  DocumentEntity,
  ProjectSummary,
} from '@logyx/core/domain';
import type { MysqlParam } from '../executor/mysql-executor.js';

export type MysqlDateValue = string | Date;

export interface DocumentRow {
  id: string;
  sid: number | string;
  name: string;
  content?: unknown;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId: string | null;
  isPublic: number | boolean;
  shareToken: string | null;
  version: number | string;
  updatedBy: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}

export function toIso(date: Date): string {
  return date.toISOString();
}

export function parseDate(value: MysqlDateValue): Date {
  return value instanceof Date ? new Date(value.getTime()) : new Date(value);
}

export function parseNullableDate(value: MysqlDateValue | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  return parseDate(value);
}

export function parseJson(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return JSON.parse(value) as unknown;
  }
  return value;
}

export function parseJsonSafe(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export function parseJsonObject(value: unknown): Record<string, unknown> {
  const parsed = parseJsonSafe(value);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return {};
}

export function orderEntitiesByIds<T extends { id: string }>(
  entities: readonly T[],
  orderedIds: readonly string[],
): T[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  return orderedIds
    .map((id) => byId.get(id))
    .filter((entity): entity is T => entity !== undefined);
}

export function stringifyJson(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return JSON.stringify(value);
}

export function toNullableJsonString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  return JSON.stringify(value);
}

const MYSQL_MAX_BIGINT_LIMIT = '18446744073709551615';

export function buildPaginationClause(skip?: number, take?: number): string {
  const parts: string[] = [];
  if (take !== undefined) {
    const safeTake = Number.isFinite(take) ? Math.max(0, Math.floor(take)) : 0;
    parts.push(`LIMIT ${safeTake}`);
  } else if (skip !== undefined) {
    parts.push(`LIMIT ${MYSQL_MAX_BIGINT_LIMIT}`);
  }
  if (skip !== undefined) {
    const safeSkip = Number.isFinite(skip) ? Math.max(0, Math.floor(skip)) : 0;
    parts.push(`OFFSET ${safeSkip}`);
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

export function toBool(value: number | boolean): boolean {
  return typeof value === 'boolean' ? value : value !== 0;
}

export function fromBool(value: boolean): number {
  return value ? 1 : 0;
}

export function buildPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

export function mapAuthorSummary(row: {
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}): DocumentAuthorSummary | null {
  if (!row.author_id) {
    return null;
  }
  return {
    id: row.author_id,
    name: row.author_name ?? null,
    email: row.author_email ?? null,
    image: row.author_image ?? null,
  };
}

export function mapProjectSummary(
  id: string | null | undefined,
  organizationId: string | null | undefined,
  name: string | null | undefined,
  authorId: string | null | undefined,
  deletedAt: MysqlDateValue | null | undefined,
): ProjectSummary | null {
  if (!id || !organizationId) {
    return null;
  }
  return {
    id,
    organizationId,
    name: name ?? null,
    authorId: authorId ?? null,
    deletedAt: parseNullableDate(deletedAt),
  };
}

export function mapDocumentRow(
  row: DocumentRow,
  includeContent: boolean,
): DocumentEntity {
  const base: DocumentEntity = {
    id: row.id,
    sid: Number(row.sid),
    name: row.name,
    authorId: row.authorId,
    projectId: row.projectId,
    folderId: row.folderId,
    isPublic: toBool(row.isPublic),
    shareToken: row.shareToken,
    version: Number(row.version),
    updatedBy: row.updatedBy,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
    author: mapAuthorSummary(row),
  };

  if (!includeContent) {
    return base;
  }

  return {
    ...base,
    content: parseJson(row.content),
    rawContent: row.rawContent ?? null,
  };
}

export function appendPatchField(
  assignments: string[],
  params: MysqlParam[],
  column: string,
  value: MysqlParam | undefined,
): void {
  if (value === undefined) {
    return;
  }
  assignments.push(`\`${column}\` = ?`);
  params.push(value);
}
