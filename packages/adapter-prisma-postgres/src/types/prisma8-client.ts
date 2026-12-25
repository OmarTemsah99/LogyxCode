export type Prisma8Row = Record<string, unknown>;

export interface Prisma8ScalarExpr {
  eq(value: unknown): unknown;
  in(values: readonly unknown[]): unknown;
  like(pattern: string): unknown;
  ilike(pattern: string): unknown;
  gt(value: unknown): unknown;
  lt(value: unknown): unknown;
}

export interface Prisma8NullableExpr extends Prisma8ScalarExpr {
  isNull(): unknown;
  isNotNull(): unknown;
  gte(value: unknown): unknown;
  lte(value: unknown): unknown;
}

export interface Prisma8OrderExpr {
  asc(): unknown;
  desc(): unknown;
}

export interface Prisma8RelationExpr {
  some(predicate: (row: Prisma8WhereBuilder) => unknown): unknown;
}

export interface Prisma8WhereBuilder {
  id: Prisma8ScalarExpr;
  sid: Prisma8ScalarExpr;
  docId: Prisma8ScalarExpr;
  sourceId: Prisma8ScalarExpr;
  targetId: Prisma8ScalarExpr;
  projectId: Prisma8ScalarExpr;
  documentId: Prisma8ScalarExpr;
  folderId: Prisma8ScalarExpr;
  parentId: Prisma8NullableExpr;
  authorId: Prisma8ScalarExpr;
  actorId: Prisma8ScalarExpr;
  updatedBy: Prisma8NullableExpr;
  uploadedBy: Prisma8ScalarExpr;
  organizationId: Prisma8ScalarExpr;
  userId: Prisma8ScalarExpr;
  ticketId: Prisma8ScalarExpr;
  uploadId: Prisma8ScalarExpr;
  fokeraId: Prisma8ScalarExpr;
  status: Prisma8ScalarExpr;
  position: Prisma8NullableExpr;
  completedAt: Prisma8NullableExpr;
  dueDate: Prisma8NullableExpr;
  thoughtsBoardId: Prisma8ScalarExpr;
  elementId: Prisma8NullableExpr;
  thoughtBubbleId: Prisma8NullableExpr;
  shareToken: Prisma8NullableExpr;
  isPublic: Prisma8ScalarExpr;
  _type: Prisma8ScalarExpr;
  context: Prisma8ScalarExpr;
  email: Prisma8ScalarExpr;
  name: Prisma8NullableExpr;
  title: Prisma8ScalarExpr;
  rawContent: Prisma8NullableExpr;
  slug: Prisma8ScalarExpr;
  keyHash: Prisma8ScalarExpr;
  deletedAt: Prisma8NullableExpr;
  createdAt: Prisma8NullableExpr;
  project: Prisma8RelationExpr;
  thoughtsBoard: Prisma8RelationExpr;
  workspaceId: Prisma8ScalarExpr;
  pluginId: Prisma8ScalarExpr;
  namespace: Prisma8ScalarExpr;
  key: Prisma8ScalarExpr;
  deviceId: Prisma8NullableExpr;
  seq: Prisma8ScalarExpr;
  mutationId: Prisma8ScalarExpr;
  entityType: Prisma8ScalarExpr;
  entityId: Prisma8ScalarExpr;
}

export interface Prisma8OrderBuilder {
  createdAt: Prisma8OrderExpr;
  updatedAt: Prisma8OrderExpr;
  deletedAt: Prisma8OrderExpr;
  position: Prisma8OrderExpr;
  seq: Prisma8OrderExpr;
  key: Prisma8OrderExpr;
}

export interface Prisma8AggregateBuilder {
  sum?(field: string): unknown;
  max?(field: string): unknown;
  count(): unknown;
}

export type Prisma8FilterInput =
  | Record<string, unknown>
  | ((row: Prisma8WhereBuilder) => unknown);

export type Prisma8OrderInput = (row: Prisma8OrderBuilder) => unknown;

export type Prisma8IncludeBuilder = (
  chain: Prisma8QueryChain,
) => Prisma8QueryChain;

export interface Prisma8QueryChain<TRow = Prisma8Row> {
  where(filter: Prisma8FilterInput): Prisma8QueryChain<TRow>;
  select(...columns: string[]): Prisma8QueryChain<TRow>;
  include(relation: string, nested?: Prisma8IncludeBuilder): Prisma8QueryChain<TRow>;
  orderBy(order: Prisma8OrderInput): Prisma8QueryChain<TRow>;
  offset(count: number): Prisma8QueryChain<TRow>;
  limit(count: number): Prisma8QueryChain<TRow>;
  forUpdate?(): Prisma8QueryChain<TRow>;
  first(filter?: Prisma8FilterInput): Promise<TRow | null>;
  all(): Promise<TRow[] | null | undefined>;
  create(data: Record<string, unknown>): Promise<TRow>;
  createAll?(rows: Record<string, unknown>[]): Promise<unknown>;
  update?(data: Record<string, unknown>): Promise<TRow>;
  updateFirst?(data: Record<string, unknown>): Promise<TRow | null>;
  updateAll?(data: Record<string, unknown>): Promise<unknown>;
  delete?(): Promise<unknown>;
  deleteFirst?(): Promise<unknown>;
  deleteAll(): Promise<unknown>;
  aggregate(
    builder: (agg: Prisma8AggregateBuilder) => Record<string, unknown>,
  ): Promise<unknown>;
}

export async function updateOne<TRow = Prisma8Row>(
  chain: Prisma8QueryChain<TRow>,
  data: Record<string, unknown>,
): Promise<TRow> {
  if (typeof chain.updateFirst === 'function') {
    const row = await chain.updateFirst(data);
    if (row === null || row === undefined) {
      throw new Error('Prisma updateFirst matched no row');
    }
    return row;
  }
  if (typeof chain.update === 'function') {
    return chain.update(data);
  }
  throw new Error('Prisma query chain does not expose updateFirst or update');
}

export async function updateMany<TRow = Prisma8Row>(
  chain: Prisma8QueryChain<TRow>,
  data: Record<string, unknown>,
): Promise<unknown> {
  if (typeof chain.updateAll === 'function') {
    return chain.updateAll(data);
  }
  throw new Error('Prisma query chain does not expose updateAll');
}

export async function createManyRows<TRow, TEntity>(
  chain: Prisma8QueryChain<TRow>,
  payloads: Record<string, unknown>[],
  mapRow: (row: unknown) => TEntity,
): Promise<TEntity[]> {
  if (payloads.length === 0) {
    return [];
  }
  if (typeof chain.createAll === 'function') {
    const result = await chain.createAll(payloads);
    return Array.isArray(result) ? result.map(mapRow) : payloads.map(mapRow);
  }
  const created: TEntity[] = [];
  for (const payload of payloads) {
    created.push(mapRow(await chain.create(payload)));
  }
  return created;
}

export async function deleteOne<TRow = Prisma8Row>(
  chain: Prisma8QueryChain<TRow>,
): Promise<unknown> {
  if (typeof chain.deleteFirst === 'function') {
    return chain.deleteFirst();
  }
  if (typeof chain.delete === 'function') {
    return chain.delete();
  }
  throw new Error('Prisma query chain does not expose deleteFirst or delete');
}

export async function deleteAndReturn<TRow = Prisma8Row>(
  findChain: Prisma8QueryChain<TRow>,
  deleteChain: Prisma8QueryChain<TRow>,
): Promise<TRow | null> {
  const existing = await findChain.first();
  if (!existing) {
    return null;
  }
  const deleted = await deleteOne(deleteChain);
  if (deleted === null || deleted === undefined) {
    return null;
  }
  if (typeof deleted === 'object' && 'id' in deleted && deleted.id !== undefined) {
    return deleted as TRow;
  }
  return existing;
}

export interface Prisma8PublicNamespace {
  readonly Document: Prisma8QueryChain;
  readonly DocumentOperation: Prisma8QueryChain;
  readonly DocumentLink: Prisma8QueryChain;
  readonly Bookmark: Prisma8QueryChain;
  readonly Upload: Prisma8QueryChain;
  readonly Organization: Prisma8QueryChain;
  readonly ApiKey: Prisma8QueryChain;
  readonly Project: Prisma8QueryChain;
  readonly Folder: Prisma8QueryChain;
  readonly Member: Prisma8QueryChain;
  readonly User: Prisma8QueryChain;
  readonly KanbanColumn: Prisma8QueryChain;
  readonly KanbanTicket: Prisma8QueryChain;
  readonly TicketAssignee: Prisma8QueryChain;
  readonly TicketAttachment: Prisma8QueryChain;
  readonly TicketComment: Prisma8QueryChain;
  readonly TicketWatcher: Prisma8QueryChain;
  readonly ThoughtsBoard: Prisma8QueryChain;
  readonly BoardElement: Prisma8QueryChain;
  readonly ThoughtBubble: Prisma8QueryChain;
  readonly Fokera: Prisma8QueryChain;
  readonly TicketDocumentLink: Prisma8QueryChain;
  readonly TicketFokeraLink: Prisma8QueryChain;
  readonly Notification: Prisma8QueryChain;
  readonly Session: Prisma8QueryChain;
  readonly PluginRecord: Prisma8QueryChain;
  readonly SyncCursor: Prisma8QueryChain;
  readonly SyncChange: Prisma8QueryChain;
}

export interface Prisma8ClientLike {
  readonly orm: {
    readonly public: Prisma8PublicNamespace;
  };
  transaction<TResult>(
    callback: (tx: Prisma8ClientLike) => Promise<TResult>,
  ): Promise<TResult>;
}
