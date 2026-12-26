import {
  TicketPriority,
  type DocumentEntity,
  type FokeraEntity,
  type KanbanTicketDetails,
  type KanbanTicketEntity,
  type KanbanTicketListItem,
  type TicketAssigneeWithUser,
  type TicketAttachmentWithUpload,
  type TicketCommentWithAuthor,
  type TicketDocumentLinkWithDocument,
  type TicketFokeraLinkWithFokera,
  type TicketWatcherWithUser,
  type UploadEntity,
  type UserEntity,
} from '@logyx/core/domain';
import type {
  CreateKanbanTicketRecordInput,
  KanbanTicketRepository,
  ListProjectTicketsOptions,
  UpdateKanbanTicketRecordInput,
} from '@logyx/core/ports';
import {
  mapDocumentEntity,
  mapFokeraEntity,
  mapKanbanTicketEntity,
  mapTicketAssigneeEntity,
  mapTicketAttachmentEntity,
  mapTicketCommentEntity,
  mapTicketDocumentLinkEntity,
  mapTicketFokeraLinkEntity,
  mapTicketWatcherEntity,
  mapUploadEntity,
  mapUserEntity,
  toCount,
  toMaxNumber,
  toString,
} from '../types/mappers.js';
import {
  deleteAndReturn,
  updateOne,
  type Prisma8ClientLike,
  type Prisma8QueryChain,
  type Prisma8Row,
} from '../types/prisma8-client.js';

export const TICKET_METADATA_FIELDS = [
  'id',
  'title',
  'priority',
  'position',
  'projectId',
  'authorId',
  'status',
  'dueDate',
  'completedAt',
  'createdAt',
  'updatedAt',
] as const;

function uniqueIds(values: readonly string[]): string[] {
  return Array.from(new Set(values.filter((id) => id.length > 0)));
}

async function loadMapByIds<TEntity extends { id: string }>(
  chain: Prisma8QueryChain,
  ids: readonly string[],
  mapRow: (row: unknown) => TEntity,
): Promise<Map<string, TEntity>> {
  const unique = uniqueIds(ids);
  if (unique.length === 0) {
    return new Map();
  }
  const rows = (await chain.where((r) => r.id.in(unique)).all()) ?? [];
  const map = new Map<string, TEntity>();
  for (const row of rows) {
    const entity = mapRow(row);
    map.set(entity.id, entity);
  }
  return map;
}

function tallyByTicketId(rows: readonly Prisma8Row[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const ticketId = toString(row.ticketId);
    counts.set(ticketId, (counts.get(ticketId) ?? 0) + 1);
  }
  return counts;
}

function groupAssigneesByTicket(
  rows: readonly Prisma8Row[],
  users: Map<string, UserEntity>,
): Map<string, TicketAssigneeWithUser[]> {
  const grouped = new Map<string, TicketAssigneeWithUser[]>();
  for (const raw of rows) {
    const entity = mapTicketAssigneeEntity(raw);
    const user = users.get(entity.userId);
    if (!user) {
      continue;
    }
    const bucket = grouped.get(entity.ticketId) ?? [];
    bucket.push({ ...entity, user });
    grouped.set(entity.ticketId, bucket);
  }
  return grouped;
}

function buildCreateTicketPayload(
  input: CreateKanbanTicketRecordInput,
  nowIso: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    title: input.title,
    description: input.description ?? null,
    priority: input.priority ?? TicketPriority.MEDIUM,
    position: input.position,
    projectId: input.projectId,
    authorId: input.authorId,
    status: input.status,
    dueDate: input.dueDate ? input.dueDate.toISOString() : null,
    completedAt: input.completedAt ? input.completedAt.toISOString() : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (input.id !== undefined) {
    payload.id = input.id;
  }
  return payload;
}

function assignNullableDate(
  target: Record<string, unknown>,
  key: 'dueDate' | 'completedAt',
  value: Date | null | undefined,
): void {
  if (value !== undefined) {
    target[key] = value === null ? null : value.toISOString();
  }
}

function buildTicketPatch(
  data: UpdateKanbanTicketRecordInput,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (data.title !== undefined) patch.title = data.title;
  if (data.description !== undefined) patch.description = data.description;
  if (data.priority !== undefined) patch.priority = data.priority;
  if (data.position !== undefined) patch.position = data.position;
  if (data.status !== undefined) patch.status = data.status;
  assignNullableDate(patch, 'dueDate', data.dueDate);
  assignNullableDate(patch, 'completedAt', data.completedAt);
  return patch;
}

function hydrateWithMap<TBase, TRel, TOut>(
  rows: readonly Prisma8Row[],
  mapBase: (row: unknown) => TBase,
  getKey: (base: TBase) => string,
  lookup: Map<string, TRel>,
  attach: (base: TBase, rel: TRel) => TOut,
): TOut[] {
  const result: TOut[] = [];
  for (const row of rows) {
    const base = mapBase(row);
    const rel = lookup.get(getKey(base));
    if (rel !== undefined) {
      result.push(attach(base, rel));
    }
  }
  return result;
}

async function hydrateTicketDetails(
  client: Prisma8ClientLike,
  ticket: KanbanTicketEntity,
): Promise<KanbanTicketDetails> {
  const pub = client.orm.public;
  const [assigneeRows, commentRows, attRows, docLinkRows, fokLinkRows, watcherRows] =
    await Promise.all([
      pub.TicketAssignee.where((a) => a.ticketId.eq(ticket.id)).all(),
      pub.TicketComment.where((c) => c.ticketId.eq(ticket.id))
        .orderBy((c) => c.createdAt.asc())
        .all(),
      pub.TicketAttachment.where((a) => a.ticketId.eq(ticket.id)).all(),
      pub.TicketDocumentLink.where((l) => l.ticketId.eq(ticket.id)).all(),
      pub.TicketFokeraLink.where((l) => l.ticketId.eq(ticket.id)).all(),
      pub.TicketWatcher.where((w) => w.ticketId.eq(ticket.id)).all(),
    ]);

  const safeAssignees = assigneeRows ?? [];
  const safeComments = commentRows ?? [];
  const safeAtts = attRows ?? [];
  const safeDocLinks = docLinkRows ?? [];
  const safeFokLinks = fokLinkRows ?? [];
  const safeWatchers = watcherRows ?? [];

  const [users, uploads, documents, fokeras] = await Promise.all([
    loadMapByIds<UserEntity>(
      pub.User,
      [
        ticket.authorId,
        ...safeAssignees.map((r) => toString(r.userId)),
        ...safeComments.map((r) => toString(r.authorId)),
        ...safeWatchers.map((r) => toString(r.userId)),
      ],
      mapUserEntity,
    ),
    loadMapByIds<UploadEntity>(
      pub.Upload.where((u) => u.deletedAt.isNull()),
      safeAtts.map((r) => toString(r.uploadId)),
      mapUploadEntity,
    ),
    loadMapByIds<DocumentEntity>(
      pub.Document,
      safeDocLinks.map((r) => toString(r.documentId)),
      mapDocumentEntity,
    ),
    loadMapByIds<FokeraEntity>(
      pub.Fokera,
      safeFokLinks.map((r) => toString(r.fokeraId)),
      mapFokeraEntity,
    ),
  ]);

  const author = users.get(ticket.authorId);
  const assignees: TicketAssigneeWithUser[] = hydrateWithMap(
    safeAssignees,
    mapTicketAssigneeEntity,
    (a) => a.userId,
    users,
    (a, user) => ({ ...a, user }),
  );
  const comments: TicketCommentWithAuthor[] = hydrateWithMap(
    safeComments,
    mapTicketCommentEntity,
    (c) => c.authorId,
    users,
    (c, commentAuthor) => ({ ...c, author: commentAuthor }),
  );
  const attachments: TicketAttachmentWithUpload[] = hydrateWithMap(
    safeAtts,
    mapTicketAttachmentEntity,
    (a) => a.uploadId,
    uploads,
    (a, upload) => ({ ...a, upload }),
  );
  const documentLinks: TicketDocumentLinkWithDocument[] = hydrateWithMap(
    safeDocLinks,
    mapTicketDocumentLinkEntity,
    (l) => l.documentId,
    documents,
    (l, document) => ({ ...l, document }),
  );
  const fokeraLinks: TicketFokeraLinkWithFokera[] = hydrateWithMap(
    safeFokLinks,
    mapTicketFokeraLinkEntity,
    (l) => l.fokeraId,
    fokeras,
    (l, fokera) => ({ ...l, fokera }),
  );
  const watchers: TicketWatcherWithUser[] = hydrateWithMap(
    safeWatchers,
    mapTicketWatcherEntity,
    (w) => w.userId,
    users,
    (w, user) => ({ ...w, user }),
  );

  return {
    ...ticket,
    ...(author ? { author } : {}),
    assignees,
    comments,
    attachments,
    documentLinks,
    fokeraLinks,
    watchers,
  };
}

async function loadListExtras(
  client: Prisma8ClientLike,
  entities: readonly KanbanTicketEntity[],
  options: ListProjectTicketsOptions,
): Promise<{
  authors: Map<string, UserEntity>;
  assigneesByTicket: Map<string, TicketAssigneeWithUser[]>;
  commentCounts: Map<string, number>;
  attachmentCounts: Map<string, number>;
}> {
  const pub = client.orm.public;
  const ticketIds = entities.map((t) => t.id);

  const [assigneeRows, commentRows, attRows] = await Promise.all([
    options.includeAssignees && ticketIds.length > 0
      ? pub.TicketAssignee.where((a) => a.ticketId.in(ticketIds)).all()
      : Promise.resolve([]),
    options.includeCounts && ticketIds.length > 0
      ? pub.TicketComment.where((c) => c.ticketId.in(ticketIds))
          .select('id', 'ticketId')
          .all()
      : Promise.resolve([]),
    options.includeCounts && ticketIds.length > 0
      ? pub.TicketAttachment.where((a) => a.ticketId.in(ticketIds))
          .select('id', 'ticketId', 'uploadId')
          .all()
      : Promise.resolve([]),
  ]);

  const safeAttRows = attRows ?? [];
  const activeUploadIds = new Set<string>();
  const uploadIds = uniqueIds(safeAttRows.map((a) => toString(a.uploadId)));
  if (uploadIds.length > 0) {
    const activeUploads =
      (await pub.Upload.where((u) => u.id.in(uploadIds))
        .where((u) => u.deletedAt.isNull())
        .select('id')
        .all()) ?? [];
    for (const u of activeUploads) {
      activeUploadIds.add(toString(u.id));
    }
  }
  const activeAttRows = safeAttRows.filter((a) =>
    activeUploadIds.has(toString(a.uploadId)),
  );

  const safeAssignees = assigneeRows ?? [];
  const userIds: string[] = [];
  if (options.includeAuthor) {
    userIds.push(...entities.map((t) => t.authorId));
  }
  if (options.includeAssignees) {
    userIds.push(...safeAssignees.map((a) => toString(a.userId)));
  }

  const users = await loadMapByIds<UserEntity>(pub.User, userIds, mapUserEntity);
  return {
    authors: users,
    assigneesByTicket: groupAssigneesByTicket(safeAssignees, users),
    commentCounts: tallyByTicketId(commentRows ?? []),
    attachmentCounts: tallyByTicketId(activeAttRows),
  };
}

export function createPrismaKanbanTicketRepository(
  client: Prisma8ClientLike,
): KanbanTicketRepository {
  const tickets = (): Prisma8ClientLike['orm']['public']['KanbanTicket'] =>
    client.orm.public.KanbanTicket;

  return {
    async findById(id: string): Promise<KanbanTicketEntity | null> {
      const row = await tickets().where((t) => t.id.eq(id)).first();
      return row ? mapKanbanTicketEntity(row) : null;
    },

    async findByIdHydrated(id: string): Promise<KanbanTicketDetails | null> {
      const row = await tickets().where((t) => t.id.eq(id)).first();
      if (!row) {
        return null;
      }
      return hydrateTicketDetails(client, mapKanbanTicketEntity(row));
    },

    async listByProject(
      projectId: string,
      options?: ListProjectTicketsOptions,
    ): Promise<KanbanTicketListItem[]> {
      let query = tickets()
        .where((t) => t.projectId.eq(projectId))
        .orderBy((t) => t.position.asc());
      if (options?.includeDescription === false) {
        query = query.select(...TICKET_METADATA_FIELDS);
      }
      const rows = (await query.all()) ?? [];
      if (rows.length === 0) {
        return [];
      }
      const entities = rows.map(mapKanbanTicketEntity);
      const opts = options ?? {};
      const extras = await loadListExtras(client, entities, opts);

      return entities.map((ticket): KanbanTicketListItem => {
        const item: KanbanTicketListItem = { ...ticket };
        if (opts.includeAuthor) {
          const author = extras.authors.get(ticket.authorId);
          if (author) {
            item.author = author;
          }
        }
        if (opts.includeAssignees) {
          item.assignees = extras.assigneesByTicket.get(ticket.id) ?? [];
        }
        if (opts.includeCounts) {
          item._count = {
            comments: extras.commentCounts.get(ticket.id) ?? 0,
            attachments: extras.attachmentCounts.get(ticket.id) ?? 0,
          };
        }
        return item;
      });
    },

    async listCompletedCandidates(
      completedColumnIds: string[],
      statusPrefix = 'col_cmp_',
    ): Promise<KanbanTicketEntity[]> {
      const byId = new Map<string, KanbanTicketEntity>();
      if (completedColumnIds.length > 0) {
        const byColRows =
          (await tickets()
            .where((t) => t.status.in(completedColumnIds))
            .all()) ?? [];
        for (const row of byColRows) {
          const entity = mapKanbanTicketEntity(row);
          byId.set(entity.id, entity);
        }
      }
      const byPrefixRows =
        (await tickets()
          .where((t) => t.status.like(`${statusPrefix}%`))
          .all()) ?? [];
      for (const row of byPrefixRows) {
        const entity = mapKanbanTicketEntity(row);
        if (entity.status.startsWith(statusPrefix)) {
          byId.set(entity.id, entity);
        }
      }
      return Array.from(byId.values());
    },

    async getMaxPosition(
      projectId: string,
      status: string,
    ): Promise<number | null> {
      const result = await tickets()
        .where((t) => t.projectId.eq(projectId))
        .where((t) => t.status.eq(status))
        .aggregate((agg) =>
          typeof agg.max === 'function'
            ? { max: agg.max('position') }
            : { count: agg.count() },
        );
      return toMaxNumber(result, 'position');
    },

    async create(
      input: CreateKanbanTicketRecordInput,
    ): Promise<KanbanTicketEntity> {
      const row = await tickets().create(
        buildCreateTicketPayload(input, new Date().toISOString()),
      );
      return mapKanbanTicketEntity(row);
    },

    async update(
      id: string,
      data: UpdateKanbanTicketRecordInput,
    ): Promise<KanbanTicketEntity> {
      const row = await updateOne(
        tickets().where((t) => t.id.eq(id)),
        buildTicketPatch(data),
      );
      return mapKanbanTicketEntity(row);
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await deleteAndReturn(
        tickets().where((t) => t.id.eq(id)),
        tickets().where((t) => t.id.eq(id)),
      );
      return deleted !== null;
    },

    async deleteMany(ids: string[]): Promise<number> {
      if (ids.length === 0) {
        return 0;
      }
      const result = await tickets().where((t) => t.id.in(ids)).deleteAll();
      return toCount(result);
    },

    async deleteByProjectAndStatuses(
      projectId: string,
      statuses: string[],
    ): Promise<number> {
      if (statuses.length === 0) {
        return 0;
      }
      const result = await tickets()
        .where((t) => t.projectId.eq(projectId))
        .where((t) => t.status.in(statuses))
        .deleteAll();
      return toCount(result);
    },
  };
}
