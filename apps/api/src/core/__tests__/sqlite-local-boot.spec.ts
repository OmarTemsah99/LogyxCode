import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import {
  TicketPriority,
  UploadContext,
  type ActorContext,
  type CoreRepositories,
  type OutboxPort,
} from '@logyx/core';

let cuidCounter = 0;
jest.unstable_mockModule('@paralleldrive/cuid2', () => ({
  createId: () =>
    `c${String(++cuidCounter).padStart(4, '0')}${randomBytes(10).toString('hex')}`,
  isCuid: (value: string) => value.startsWith('c') && value.length >= 20,
}));

const STRIPPED_ENV_KEYS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'PROJECT_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'MYSQL_URL',
  'MONGODB_URL',
  'RESEND_API_KEY',
  'ENCRYPTION_MASTER_KEY',
] as const;

const VALID_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

function makeActor(
  userId: string,
  name: string,
  email: string,
  organizationId: string,
): ActorContext {
  return {
    userId,
    name,
    email,
    emailVerified: true,
    activeOrganizationId: organizationId,
    mode: 'local',
    readOnly: false,
  };
}

function seedOrganizationAndMembers(
  db: DatabaseSync,
  orgId: string,
  ownerId: string,
  ownerEmail: string,
  collaboratorId: string,
  collaboratorEmail: string,
): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO "Organization" ("id", "name", "slug", "createdAt", "metadata")
     VALUES (?, ?, ?, ?, ?)`,
  ).run(orgId, 'Local SQLite Workspace', 'local-sqlite-ws', nowIso, '{}');

  const insertMember = db.prepare(
    `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  insertMember.run(`mem_owner_${orgId}`, orgId, ownerId, ownerEmail, 'owner', nowIso);
  insertMember.run(
    `mem_collab_${orgId}`,
    orgId,
    collaboratorId,
    collaboratorEmail,
    'member',
    nowIso,
  );

  const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
  db.prepare(
    `INSERT INTO "Session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId", "activeOrganizationId")
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    `sess_owner_${orgId}`,
    expiresAt,
    `tok_${randomBytes(12).toString('hex')}`,
    nowIso,
    nowIso,
    ownerId,
    orgId,
  );
}

async function waitFor<T>(
  check: () => Promise<T | null>,
  timeoutMs = 3000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value !== null) {
      return value;
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 25);
    });
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function restoreEnv(snapshot: NodeJS.ProcessEnv): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in snapshot)) {
      delete process.env[key];
    }
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe('SQLite local-first AppModule boot (e2e)', () => {
  const originalEnv: NodeJS.ProcessEnv = { ...process.env };
  let tmpDir: string;
  let localSqlitePath: string;
  let localStorageDir: string;
  let app: INestApplication;

  let hasPrisma8Instance: () => boolean;
  let getAuthDatabase: () => unknown;
  let closeAuthDatabase: () => Promise<void>;
  let authDb: DatabaseSync;

  let healthControllerType: typeof import('../../health-check.controller.js').HealthCheckController;
  let coreRepositoriesToken: symbol;
  let outboxPortToken: symbol;
  let blobStoragePortToken: symbol;
  let projectsServiceType: typeof import('../../projects/projects.service.js').ProjectsService;
  let foldersServiceType: typeof import('../../folders/folders.service.js').FoldersService;
  let documentsServiceType: typeof import('../../documents/documents.service.js').DocumentsService;
  let bookmarksServiceType: typeof import('../../bookmarks/bookmarks.service.js').BookmarksService;
  let uploadsServiceType: typeof import('../../uploads/uploads.service.js').UploadsService;
  let thoughtsBoardServiceType: typeof import('../../thoughts-board/thoughts-board.service.js').ThoughtsBoardService;
  let fokeraServiceType: typeof import('../../fokera/fokera.service.js').FokeraService;
  let kanbanColumnsServiceType: typeof import('../../kanban/kanban-columns.service.js').KanbanColumnsService;
  let kanbanServiceType: typeof import('../../kanban/kanban.service.js').KanbanService;
  let kanbanRelationsServiceType: typeof import('../../kanban/kanban-relations.service.js').KanbanRelationsService;
  let searchServiceType: typeof import('../../search/search.service.js').SearchService;
  let notificationServiceType: typeof import('../../notifications/notifications.service.js').NotificationService;
  let dataloaderServiceType: typeof import('../../dataloader/dataloader.service.js').DataloaderService;

  beforeAll(async () => {
    tmpDir = mkdtempSync(path.join(tmpdir(), 'logyx-sqlite-boot-'));
    localSqlitePath = path.join(tmpDir, 'local.db');
    localStorageDir = path.join(tmpDir, 'blobs');
    const emptyEnvPath = path.join(tmpDir, 'empty.env');
    writeFileSync(emptyEnvPath, '', 'utf8');

    for (const key of STRIPPED_ENV_KEYS) {
      delete process.env[key];
      // Prevent dotenv.config() inside auth.ts from repopulating keys from apps/api/.env.
      process.env[key] = '';
    }
    // eslint-disable-next-line turbo/no-undeclared-env-vars -- isolated test env prevents dotenv/config from reading apps/api/.env
    process.env.DOTENV_CONFIG_PATH = emptyEnvPath;
    process.env.DB_DRIVER = 'sqlite';
    process.env.LOCAL_SQLITE_PATH = localSqlitePath;
    process.env.STORAGE_DRIVER = 'local-fs';
    process.env.LOCAL_STORAGE_DIR = localStorageDir;
    process.env.CRYPTO_DRIVER = 'aes-gcm';
    process.env.MAIL_DRIVER = 'noop';
    process.env.BETTER_AUTH_SECRET =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.BETTER_AUTH_URL = 'http://localhost:8000';

    const prisma8Module = await import('../../lib/prisma8.js');
    hasPrisma8Instance = prisma8Module.hasPrisma8Instance;

    const authDbModule = await import('../../lib/auth-db.js');
    getAuthDatabase = authDbModule.getAuthDatabase;
    closeAuthDatabase = authDbModule.closeAuthDatabase;

    // Sequential dynamic imports avoid Jest VM module linking races on shared deps.
    const appModuleMod = await import('../../app.module.js');
    const healthMod = await import('../../health-check.controller.js');
    const tokensMod = await import('../core.tokens.js');
    const projectsMod = await import('../../projects/projects.service.js');
    const foldersMod = await import('../../folders/folders.service.js');
    const documentsMod = await import('../../documents/documents.service.js');
    const bookmarksMod = await import('../../bookmarks/bookmarks.service.js');
    const uploadsMod = await import('../../uploads/uploads.service.js');
    const thoughtsBoardMod = await import(
      '../../thoughts-board/thoughts-board.service.js'
    );
    const fokeraMod = await import('../../fokera/fokera.service.js');
    const kanbanColumnsMod = await import(
      '../../kanban/kanban-columns.service.js'
    );
    const kanbanMod = await import('../../kanban/kanban.service.js');
    const kanbanRelationsMod = await import(
      '../../kanban/kanban-relations.service.js'
    );
    const searchMod = await import('../../search/search.service.js');
    const notificationsMod = await import(
      '../../notifications/notifications.service.js'
    );
    const dataloaderMod = await import('../../dataloader/dataloader.service.js');

    healthControllerType = healthMod.HealthCheckController;
    coreRepositoriesToken = tokensMod.CORE_REPOSITORIES;
    outboxPortToken = tokensMod.OUTBOX_PORT;
    blobStoragePortToken = tokensMod.BLOB_STORAGE_PORT;
    projectsServiceType = projectsMod.ProjectsService;
    foldersServiceType = foldersMod.FoldersService;
    documentsServiceType = documentsMod.DocumentsService;
    bookmarksServiceType = bookmarksMod.BookmarksService;
    uploadsServiceType = uploadsMod.UploadsService;
    thoughtsBoardServiceType = thoughtsBoardMod.ThoughtsBoardService;
    fokeraServiceType = fokeraMod.FokeraService;
    kanbanColumnsServiceType = kanbanColumnsMod.KanbanColumnsService;
    kanbanServiceType = kanbanMod.KanbanService;
    kanbanRelationsServiceType = kanbanRelationsMod.KanbanRelationsService;
    searchServiceType = searchMod.SearchService;
    notificationServiceType = notificationsMod.NotificationService;
    dataloaderServiceType = dataloaderMod.DataloaderService;

    const moduleRef = await Test.createTestingModule({
      imports: [appModuleMod.AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: false });
    await app.init();

    const rawAuthDb = getAuthDatabase();
    if (!(rawAuthDb instanceof DatabaseSync)) {
      throw new Error('Expected getAuthDatabase() to return a SQLite DatabaseSync instance');
    }
    authDb = rawAuthDb;
  }, 30_000);

  afterAll(async () => {
    try {
      if (app) {
        await app.close();
      }
    } finally {
      if (closeAuthDatabase) {
        await closeAuthDatabase();
      }
      if (tmpDir) {
        rmSync(tmpDir, { recursive: true, force: true });
      }
      restoreEnv(originalEnv);
    }
  });

  it('boots AppModule with zero Postgres usage and completes a full SQLite + local-fs vertical slice', async () => {
    expect(process.env.DATABASE_URL).toBe('');
    expect(hasPrisma8Instance()).toBe(false);
    expect(authDb).toBeInstanceOf(DatabaseSync);

    const healthController = app.get(healthControllerType);
    const health = await healthController.check();
    expect(health.status).toBe('ok');
    expect(typeof health.timestamp).toBe('string');

    const repos = app.get<CoreRepositories>(coreRepositoriesToken);
    const outbox = app.get<OutboxPort>(outboxPortToken);
    const blobStorage = app.get(blobStoragePortToken);
    expect(blobStorage).toBeInstanceOf(LocalFsBlobAdapter);
    const localFsBlobs = blobStorage as LocalFsBlobAdapter;

    const owner = await repos.users.create({
      email: 'owner@local.test',
      name: 'Owner User',
      emailVerified: true,
    });
    const collaborator = await repos.users.create({
      email: 'collab@local.test',
      name: 'Collab User',
      emailVerified: true,
    });

    const orgId = 'org_local_sqlite_e2e';
    seedOrganizationAndMembers(
      authDb,
      orgId,
      owner.id,
      owner.email,
      collaborator.id,
      collaborator.email,
    );

    const ownerActor = makeActor(owner.id, 'Owner User', owner.email, orgId);
    const collabActor = makeActor(
      collaborator.id,
      'Collab User',
      collaborator.email,
      orgId,
    );

    const projectsService = app.get(projectsServiceType);
    const foldersService = app.get(foldersServiceType);
    const documentsService = app.get(documentsServiceType);
    const bookmarksService = app.get(bookmarksServiceType);
    const uploadsService = app.get(uploadsServiceType);
    const thoughtsBoardService = app.get(thoughtsBoardServiceType);
    const fokeraService = app.get(fokeraServiceType);
    const kanbanColumnsService = app.get(kanbanColumnsServiceType);
    const kanbanService = app.get(kanbanServiceType);
    const kanbanRelationsService = app.get(kanbanRelationsServiceType);
    const searchService = app.get(searchServiceType);
    const notificationService = app.get(notificationServiceType);

    const project = await projectsService.createProject(
      { name: 'Local Boot Project', organizationId: orgId },
      ownerActor,
    );
    const folder = await foldersService.createFolder(
      { name: 'Specs Folder', projectId: project.id },
      ownerActor,
    );

    const secretText = 'Top secret local-first architecture blueprint';
    const blocks = [
      {
        id: 'blk-1',
        type: 'paragraph',
        content: [{ type: 'text', text: secretText, styles: {} }],
      },
    ];
    const createdDoc = await documentsService.createDocument(
      {
        name: 'Blueprint Encrypted Spec',
        rawContent: secretText,
        content: blocks,
        projectId: project.id,
        folderId: folder.id,
      },
      ownerActor,
    );
    expect(createdDoc.rawContent).toBe(secretText);

    const orgRow = authDb
      .prepare('SELECT "metadata" FROM "Organization" WHERE "id" = ?')
      .get(orgId) as { metadata: string | null } | undefined;
    expect(orgRow?.metadata).toBeTruthy();
    const parsedMeta = JSON.parse(orgRow?.metadata ?? '{}') as {
      encryption?: { wrappedKey?: string };
    };
    expect(parsedMeta.encryption?.wrappedKey).toBeTruthy();

    const docRow = authDb
      .prepare('SELECT "rawContent", "content" FROM "Document" WHERE "id" = ?')
      .get(createdDoc.id) as
      | { rawContent: string | null; content: string | null }
      | undefined;
    expect(docRow?.rawContent).toBeTruthy();
    expect(docRow?.rawContent).not.toContain(secretText);
    expect(docRow?.content).not.toContain(secretText);

    const fetchedDoc = await documentsService.document(
      { id: createdDoc.id },
      ownerActor,
    );
    expect(fetchedDoc?.rawContent).toBe(secretText);
    expect(fetchedDoc?.content).toEqual(blocks);

    const bookmarkResult = await bookmarksService.toggleBookmark(
      owner.id,
      createdDoc.id,
      ownerActor,
    );
    expect(bookmarkResult.bookmarked).toBe(true);

    const signedUpload = await uploadsService.getPresignedUploadUrl(
      owner.id,
      {
        filename: 'diagram.png',
        mimeType: 'image/png',
        size: VALID_PNG_BYTES.byteLength,
        context: UploadContext.DOCUMENT_ATTACHMENT,
        workspaceId: orgId,
      },
      ownerActor,
    );
    expect(signedUpload.uploadUrl).toContain(
      '/internal/local-blobs/attachments/',
    );
    expect(
      localFsBlobs.verifyUploadToken(
        'attachments',
        signedUpload.key,
        signedUpload.token,
      ),
    ).toBe(true);

    await localFsBlobs.putObject(
      'attachments',
      signedUpload.key,
      VALID_PNG_BYTES,
      'image/png',
    );
    const confirmedUpload = await uploadsService.confirmUpload(
      owner.id,
      {
        key: signedUpload.key,
        context: UploadContext.DOCUMENT_ATTACHMENT,
        filename: 'diagram.png',
        mimeType: 'image/png',
        size: VALID_PNG_BYTES.byteLength,
        documentId: createdDoc.id,
        projectId: project.id,
      },
      ownerActor,
    );
    expect(confirmedUpload.key).toBe(signedUpload.key);
    expect(
      existsSync(path.join(localStorageDir, 'attachments', signedUpload.key)),
    ).toBe(true);

    const board = await thoughtsBoardService.getOrCreateBoard(
      project.id,
      ownerActor,
    );
    const fokera = await fokeraService.createFokera(
      board.id,
      120,
      240,
      ownerActor,
      'Canvas Architecture Node',
    );

    const columns = await kanbanColumnsService.findColumnsByProject(
      project.id,
      ownerActor,
    );
    expect(columns).toHaveLength(4);
    expect(columns.map((column) => column.name)).toEqual([
      'Todo',
      'In Progress',
      'In Review',
      'Completed',
    ]);

    const ticket = await kanbanService.createTicket(
      {
        title: 'Wire SQLite local boot test',
        projectId: project.id,
        priority: TicketPriority.HIGH,
        assigneeIds: [collaborator.id],
      },
      ownerActor,
    );
    const comment = await kanbanRelationsService.addComment(
      ticket.id,
      'Please verify local boot slice',
      ownerActor,
    );
    expect(comment.content).toBe('Please verify local boot slice');

    const notification = await waitFor(async () => {
      const items = await notificationService.getNotifications(
        collaborator.id,
        collabActor,
      );
      return (
        items.find(
          (item) => item.ticketId === ticket.id && item.type === 'COMMENT_ADDED',
        ) ?? null
      );
    });
    expect(notification.read).toBe(false);

    // notifications.markAsRead deletes the notification row and returns the removed record.
    const marked = await notificationService.markAsRead(
      notification.id,
      collaborator.id,
      collabActor,
    );
    expect(marked?.id).toBe(notification.id);
    const remainingNotifications = await notificationService.getNotifications(
      collaborator.id,
      collabActor,
    );
    expect(
      remainingNotifications.some((item) => item.id === notification.id),
    ).toBe(false);

    const docSearch = await searchService.searchWorkspace(
      owner.id,
      'Blueprint',
      orgId,
      'document',
      10,
      ownerActor,
    );
    expect(docSearch.some((item) => item.id === createdDoc.id)).toBe(true);

    const resolvedDoc = await searchService.resolveResource(
      owner.id,
      'Blueprint Encrypted',
      'document',
      project.id,
      orgId,
      ownerActor,
    );
    expect(resolvedDoc).toEqual({
      id: createdDoc.id,
      name: createdDoc.name,
    });

    const workspaceContext = await searchService.buildWorkspaceContext(
      owner.id,
      ownerActor,
    );
    expect(workspaceContext.active_workspace?.id).toBe(orgId);
    expect(
      workspaceContext.recent.some((item) => item.id === createdDoc.id),
    ).toBe(true);
    expect(
      workspaceContext.pinned.some((item) => item.id === createdDoc.id),
    ).toBe(true);

    const loaders = await app.resolve(dataloaderServiceType);
    const docCount = await loaders
      .createDocumentCountByProjectIdLoader()
      .load(project.id);
    expect(docCount).toBe(1);

    const boardFokeras = await loaders
      .createFokerasByBoardIdLoader()
      .load(board.id);
    expect(boardFokeras.map((item) => item.id)).toContain(fokera.id);

    const ticketAssignees = await loaders
      .createAssigneesByTicketIdLoader()
      .load(ticket.id);
    expect(ticketAssignees.map((item) => item.userId)).toContain(
      collaborator.id,
    );

    const pendingOutbox = await outbox.listPending(orgId, 100);
    const entityTypes = new Set(pendingOutbox.map((entry) => entry.entityType));
    expect(pendingOutbox.length).toBeGreaterThanOrEqual(3);
    expect(entityTypes.has('document')).toBe(true);
    expect(entityTypes.has('bookmark')).toBe(true);
    expect(entityTypes.has('upload')).toBe(true);

    const outboxCountRow = authDb
      .prepare('SELECT COUNT(*) AS count FROM "sync_outbox" WHERE "workspaceId" = ?')
      .get(orgId) as { count: number } | undefined;
    expect(Number(outboxCountRow?.count ?? 0)).toBeGreaterThanOrEqual(3);

    expect(hasPrisma8Instance()).toBe(false);
  }, 30_000);

  it('accepts JSON GraphQL payloads larger than 100kb without HTTP 413', async () => {
    await app.listen(0, '127.0.0.1');
    const url = `${await app.getUrl()}/graphql`;
    const oversizedVariable = 'x'.repeat(200 * 1024);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'query LargePayloadCheck($data: String!) { hello }',
        variables: { data: oversizedVariable },
      }),
    });
    const text = await res.text();

    expect(res.status).not.toBe(413);
    expect(text).not.toContain('PayloadTooLargeError');
    expect(res.headers.get('content-type')).toContain('application/json');
  }, 30_000);
});
