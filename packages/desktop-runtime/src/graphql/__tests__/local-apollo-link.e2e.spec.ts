import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApolloClient, gql, InMemoryCache } from '@apollo/client';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import {
  Kind,
  isObjectType,
  parse,
  validate,
  type OperationDefinitionNode,
} from 'graphql';
import {
  createDesktopRuntime,
  type DesktopRuntime,
  type TauriIpcTransport,
} from '../../core/index.js';
import {
  ACTIVE_WORKSPACE_STORAGE_KEY,
  LOGYX_GRAPHQL_SDL,
  LocalPresenceStore,
  buildLocalGraphQLSchema,
  createLocalApolloLink,
  resolveActiveWorkspaceId,
} from '../index.js';
import { DateTimeScalar, JSONScalar } from '../scalars.js';

const TEST_MASTER_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function jsonClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMockTauriHost(dbPath: string): {
  rawSqlite: NodeSqliteExecutor;
  transport: TauriIpcTransport;
} {
  const rawSqlite = new NodeSqliteExecutor(dbPath);
  const blobs = new Map<string, number[]>();
  const keychain = new Map<string, string>([
    ['master-encryption-key', TEST_MASTER_KEY],
  ]);

  const transport: TauriIpcTransport = {
    invoke: async (cmd, rawArgs) => {
      const args = rawArgs ? jsonClone(rawArgs) : {};
      switch (cmd) {
        case 'sqlite_query':
          return jsonClone(
            await rawSqlite.query(
              String(args.sql),
              (args.params ?? []) as Array<
                string | number | boolean | null | Uint8Array
              >,
            ),
          );
        case 'sqlite_execute': {
          const res = await rawSqlite.execute(
            String(args.sql),
            (args.params ?? []) as Array<
              string | number | boolean | null | Uint8Array
            >,
          );
          return jsonClone({
            changes: res.changes,
            lastInsertRowid:
              typeof res.lastInsertRowid === 'bigint'
                ? Number(res.lastInsertRowid)
                : (res.lastInsertRowid ?? 0),
          });
        }
        case 'sqlite_begin':
          await rawSqlite.execute('BEGIN IMMEDIATE;');
          return undefined;
        case 'sqlite_commit':
          await rawSqlite.execute('COMMIT;');
          return undefined;
        case 'sqlite_rollback':
          await rawSqlite.execute('ROLLBACK;');
          return undefined;
        case 'sqlite_info':
          return { dbPath, journalMode: 'wal', foreignKeys: true };
        case 'blob_put': {
          const key = `${String(args.bucket)}/${String(args.key)}`;
          const data = (args.data as number[]) ?? [];
          blobs.set(key, data);
          return {
            bucket: args.bucket,
            key: args.key,
            size: data.length,
            url: `logyx-blob://${String(args.bucket)}/${String(args.key)}`,
          };
        }
        case 'blob_get':
          return blobs.get(`${String(args.bucket)}/${String(args.key)}`) ?? [];
        case 'blob_delete': {
          let deleted = 0;
          for (const item of (args.keys as string[]) ?? []) {
            if (blobs.delete(`${String(args.bucket)}/${item}`)) {
              deleted += 1;
            }
          }
          return { deleted };
        }
        case 'blob_exists':
          return blobs.has(`${String(args.bucket)}/${String(args.key)}`);
        case 'blob_info':
          return { rootDir: '/mock/blobs' };
        case 'keychain_set':
          keychain.set(String(args.account), String(args.secret));
          return undefined;
        case 'keychain_get':
          return keychain.get(String(args.account)) ?? null;
        case 'keychain_delete':
          return keychain.delete(String(args.account));
        case 'keychain_get_or_create_master_key': {
          const account = String(args.account ?? 'master-encryption-key');
          const existing = keychain.get(account);
          if (existing) {
            return existing;
          }
          keychain.set(account, TEST_MASTER_KEY);
          return TEST_MASTER_KEY;
        }
        case 'vault_status':
          return { vaultDir: null, watching: false };
        case 'vault_configure':
          return { vaultDir: args.vaultDir ?? null, watching: false };
        case 'vault_write_note':
          return { relativePath: `${String(args.docId)}.md` };
        case 'vault_delete_note':
          return { deleted: false };
        case 'vault_scan_notes':
          return [];
        default:
          throw new Error(`Unexpected IPC command: ${cmd}`);
      }
    },
    listen: async () => () => undefined,
  };

  return { rawSqlite, transport };
}

function collectGraphqlFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      results.push(...collectGraphqlFiles(fullPath));
    } else if (fullPath.endsWith('.graphql')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

describe('Local GraphQL Executor & Apollo Link E2E', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(currentDir, '../../../../..');
  let tempDir = '';
  let rawSqlite: NodeSqliteExecutor;
  let runtime: DesktopRuntime;
  let client: ApolloClient;

  beforeAll(async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'logyx-gql-link-'));
    const host = createMockTauriHost(path.join(tempDir, 'desktop.db'));
    rawSqlite = host.rawSqlite;
    runtime = await createDesktopRuntime({
      transport: host.transport,
      deviceId: 'test-gql-device-1',
    });
    const link = createLocalApolloLink(async () => runtime);
    client = new ApolloClient({
      link,
      cache: new InMemoryCache(),
      defaultOptions: {
        query: { fetchPolicy: 'no-cache' },
        mutate: { fetchPolicy: 'no-cache' },
      },
    });
  });

  afterAll(async () => {
    await client?.stop();
    await runtime?.dispose();
    await rawSqlite?.close();
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('matches apps/api/src/schema.gql verbatim and wires every web operation', () => {
    const apiSchemaPath = path.join(repoRoot, 'apps/api/src/schema.gql');
    const apiSdl = readFileSync(apiSchemaPath, 'utf8');
    expect(LOGYX_GRAPHQL_SDL).toBe(apiSdl);

    const schema = buildLocalGraphQLSchema();
    const webGqlFiles = [
      ...collectGraphqlFiles(path.join(repoRoot, 'apps/web/src/graphql')),
      path.join(repoRoot, 'apps/web/graphql/api-keys.graphql'),
    ];
    expect(webGqlFiles.length).toBeGreaterThan(15);

    const queryFields = schema.getQueryType()?.getFields() ?? {};
    const mutationFields = schema.getMutationType()?.getFields() ?? {};
    const subscriptionFields = schema.getSubscriptionType()?.getFields() ?? {};

    for (const file of webGqlFiles) {
      const doc = parse(readFileSync(file, 'utf8'));
      const errors = validate(schema, doc);
      expect(errors).toEqual([]);

      for (const def of doc.definitions) {
        if (def.kind !== Kind.OPERATION_DEFINITION) {
          continue;
        }
        const op = def as OperationDefinitionNode;
        const fields =
          op.operation === 'query'
            ? queryFields
            : op.operation === 'mutation'
              ? mutationFields
              : subscriptionFields;
        for (const sel of op.selectionSet.selections) {
          if (sel.kind !== Kind.FIELD) {
            continue;
          }
          const field = fields[sel.name.value];
          expect(field).toBeDefined();
          if (op.operation === 'subscription') {
            expect(typeof field?.subscribe).toBe('function');
          } else {
            expect(typeof field?.resolve).toBe('function');
          }
        }
      }
    }
    const docType = schema.getType('Document');
    expect(docType && isObjectType(docType)).toBe(true);
  });

  it('handles DateTime and JSON scalar conversions and workspace context helper', () => {
    const now = new Date('2026-12-25T12:00:00.000Z');
    expect(DateTimeScalar.serialize(now)).toBe(now.toISOString());
    expect(DateTimeScalar.serialize(now.toISOString())).toBe(now.toISOString());
    expect(DateTimeScalar.serialize(now.getTime())).toBe(now.toISOString());
    expect(DateTimeScalar.parseValue(now)).toEqual(now);
    expect(DateTimeScalar.parseValue(now.toISOString())).toEqual(now);
    expect(DateTimeScalar.parseValue(now.getTime())).toEqual(now);
    expect(
      DateTimeScalar.parseLiteral(
        { kind: Kind.STRING, value: now.toISOString() },
        {},
      ),
    ).toEqual(now);
    expect(DateTimeScalar.parseLiteral({ kind: Kind.NULL }, {})).toBeNull();
    expect(() => DateTimeScalar.serialize('not-a-date')).toThrow();
    expect(() => DateTimeScalar.parseValue({})).toThrow();

    expect(JSONScalar.serialize(undefined)).toBeNull();
    expect(JSONScalar.serialize({ a: [1, true, null, 'x'] })).toEqual({
      a: [1, true, null, 'x'],
    });
    expect(
      JSONScalar.parseLiteral(
        {
          kind: Kind.OBJECT,
          fields: [
            {
              kind: Kind.OBJECT_FIELD,
              name: { kind: Kind.NAME, value: 'k' },
              value: { kind: Kind.VARIABLE, name: { kind: Kind.NAME, value: 'v' } },
            },
            {
              kind: Kind.OBJECT_FIELD,
              name: { kind: Kind.NAME, value: 'arr' },
              value: {
                kind: Kind.LIST,
                values: [
                  { kind: Kind.INT, value: '3' },
                  { kind: Kind.BOOLEAN, value: true },
                  { kind: Kind.NULL },
                ],
              },
            },
          ],
        },
        { v: 'hello' },
      ),
    ).toEqual({ k: 'hello', arr: [3, true, null] });

    expect(resolveActiveWorkspaceId(runtime)).toBe(runtime.workspaceId);
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string): string | null =>
          key === ACTIVE_WORKSPACE_STORAGE_KEY ? 'custom_ws' : null,
      },
    };
    try {
      expect(resolveActiveWorkspaceId(runtime)).toBe('custom_ws');
    } finally {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('executes Organizations, Users, Plugins, Projects, and Folders operations', async () => {
    const helloRes = await client.query<{
      hello: string;
      helloUser: string;
      me: { id: string; email: string; name: string | null };
      myOrganizations: Array<{ id: string; name: string; slug: string }>;
      installedPlugins: Array<{ id: string; enabled: boolean }>;
    }>({
      query: gql`
        query BootMeta($name: String!) {
          hello
          helloUser(name: $name)
          me {
            id
            email
            name
          }
          myOrganizations {
            id
            name
            slug
          }
          installedPlugins {
            id
            enabled
          }
        }
      `,
      variables: { name: 'Logyx' },
    });
    expect(helloRes.data?.hello).toBe('Hello World!');
    expect(helloRes.data?.helloUser).toBe('Hello Logyx!');
    expect(helloRes.data?.me.id).toBe(runtime.userId);
    expect(helloRes.data?.myOrganizations[0]?.id).toBe(runtime.workspaceId);
    expect(helloRes.data?.installedPlugins.length).toBeGreaterThanOrEqual(16);

    const orgDetails = await client.query<{
      organization: { id: string; name: string };
      workspaceMembers: Array<{ userId: string; role: string; user: { id: string } }>;
      workspacePlanStatus: {
        workspaceId: string;
        tier: string;
        isFounderUnlimited: boolean;
        isTrialActive: boolean;
        trialDaysRemaining: number;
        trialEndsAt: string | null;
        maxProjects: number;
        maxDocuments: number;
        maxCanvasElements: number;
        mcpWriteEnabled: boolean;
      };
    }>({
      query: gql`
        query OrgDetails($wsId: String!) {
          organization(id: $wsId) {
            id
            name
          }
          workspaceMembers(workspaceId: $wsId) {
            userId
            role
            user {
              id
            }
          }
          workspacePlanStatus(workspaceId: $wsId) {
            workspaceId
            tier
            isFounderUnlimited
            isTrialActive
            trialDaysRemaining
            trialEndsAt
            maxProjects
            maxDocuments
            maxCanvasElements
            mcpWriteEnabled
          }
        }
      `,
      variables: { wsId: runtime.workspaceId },
    });
    expect(orgDetails.data?.organization.id).toBe(runtime.workspaceId);
    expect(orgDetails.data?.workspaceMembers[0]?.role).toBe('owner');
    expect(orgDetails.data?.workspacePlanStatus).toMatchObject({
      workspaceId: runtime.workspaceId,
      tier: 'LOCAL_UNLIMITED',
      isFounderUnlimited: false,
      isTrialActive: false,
      trialDaysRemaining: 0,
      trialEndsAt: null,
      maxProjects: 1_000_000,
      maxDocuments: 1_000_000,
      maxCanvasElements: 1_000_000,
      mcpWriteEnabled: true,
    });

    await runtime.saveSyncConfig({
      serverUrl: 'http://localhost:8000/graphql',
      cloudWorkspaceId: 'self_hosted_org',
    });
    const selfHostedPlan = await client.query<{
      workspacePlanStatus: { tier: string; isTrialActive: boolean };
    }>({
      query: gql`
        query SelfHostedPlan($wsId: String!) {
          workspacePlanStatus(workspaceId: $wsId) {
            tier
            isTrialActive
          }
        }
      `,
      variables: { wsId: runtime.workspaceId },
      fetchPolicy: 'network-only',
    });
    expect(selfHostedPlan.data?.workspacePlanStatus).toMatchObject({
      tier: 'LOCAL_UNLIMITED',
      isTrialActive: false,
    });

    await runtime.saveSyncConfig({
      serverUrl: 'https://api.logyxcode.dev/graphql',
      cloudWorkspaceId: 'cloud_org_1',
    });
    const cloudPlan = await client.query<{
      workspacePlanStatus: { tier: string; isTrialActive: boolean };
    }>({
      query: gql`
        query CloudPlan($wsId: String!) {
          workspacePlanStatus(workspaceId: $wsId) {
            tier
            isTrialActive
          }
        }
      `,
      variables: { wsId: runtime.workspaceId },
      fetchPolicy: 'network-only',
    });
    expect(cloudPlan.data?.workspacePlanStatus).toMatchObject({
      tier: 'LOCAL_UNLIMITED',
      isTrialActive: false,
    });

    await runtime.disconnectCloudSync();

    const userUpdate = await client.mutate<{
      updateUser: { id: string; name: string };
    }>({
      mutation: gql`
        mutation UpdateLocalUser($input: UpdateUserInput!) {
          updateUser(updateUserInput: $input) {
            id
            name
          }
        }
      `,
      variables: { input: { id: runtime.userId, name: 'Local Architect' } },
    });
    expect(userUpdate.data?.updateUser.name).toBe('Local Architect');

    const usersForbidden = await client.query({
      query: gql`
        query ForbiddenUsers {
          users {
            id
          }
        }
      `,
      errorPolicy: 'all',
    });
    expect(usersForbidden.error).toBeDefined();

    const cloudAuthErr = await client.mutate({
      mutation: gql`
        mutation ForgotLocal($email: String!) {
          forgotPassword(email: $email)
        }
      `,
      variables: { email: 'local@logyxcode.desktop' },
      errorPolicy: 'all',
    });
    expect(cloudAuthErr.error).toBeDefined();

    const createProj = await client.mutate<{
      createProject: { id: string; name: string; documentCount: number; author: { id: string } };
    }>({
      mutation: gql`
        mutation CreateProj($input: CreateProjectInput!) {
          createProject(createProjectInput: $input) {
            id
            name
            documentCount
            author {
              id
            }
          }
        }
      `,
      variables: { input: { name: 'Apollo Project', workspaceId: runtime.workspaceId } },
    });
    const projectId = createProj.data!.createProject.id;
    expect(createProj.data?.createProject.documentCount).toBe(0);
    expect(createProj.data?.createProject.author.id).toBe(runtime.userId);

    const renameProj = await client.mutate<{ renameProject: { id: string; name: string } }>({
      mutation: gql`
        mutation RenameProj($input: RenameProjectInput!) {
          renameProject(renameProjectInput: $input) {
            id
            name
          }
        }
      `,
      variables: { input: { id: projectId, name: 'Apollo Renamed' } },
    });
    expect(renameProj.data?.renameProject.name).toBe('Apollo Renamed');

    const createFolder = await client.mutate<{
      createFolder: { id: string; name: string; author: { id: string } };
    }>({
      mutation: gql`
        mutation CreateFld($input: CreateFolderInput!) {
          createFolder(createFolderInput: $input) {
            id
            name
            author {
              id
            }
          }
        }
      `,
      variables: { input: { name: 'Specs', projectId } },
    });
    const folderId = createFolder.data!.createFolder.id;

    await client.mutate({
      mutation: gql`
        mutation UpdateAndRenameFld($rename: RenameFolderInput!, $update: UpdateFolderInput!) {
          renameFolder(renameFolderInput: $rename) { id name }
          updateFolder(updateFolderInput: $update) { id name }
        }
      `,
      variables: {
        rename: { id: folderId, name: 'Specs v1' },
        update: { id: folderId, name: 'Specs v2' },
      },
    });
    const foldersRes = await client.query<{ myFolders: Array<{ id: string; name: string }> }>({
      query: gql`
        query ListFld($projectId: String!) {
          myFolders(projectId: $projectId) {
            id
            name
          }
        }
      `,
      variables: { projectId },
    });
    expect(foldersRes.data?.myFolders[0]?.name).toBe('Specs v2');

    await client.mutate({
      mutation: gql`
        mutation SoftDelAndRestore($folderId: String!, $projectId: String!) {
          removeFolder(id: $folderId) { id }
          restoreFolder(id: $folderId) { id }
          removeProject(id: $projectId) { id }
          restoreProject(id: $projectId) { id }
        }
      `,
      variables: { folderId, projectId },
    });
  });

  it('executes Documents, Links, Graph, Share Links, and Bookmarks operations', async () => {
    const docARes = await client.mutate<{
      createDocument: { id: string; sid: number; name: string; author: { id: string }; content: unknown };
    }>({
      mutation: gql`
        mutation CreateDocA($input: CreateDocumentInput!) {
          createDocument(createDocumentInput: $input) {
            id
            sid
            name
            content
            author { id }
          }
        }
      `,
      variables: {
        input: {
          name: 'Alpha Design Spec',
          projectId: runtime.projectId,
          content: [{ id: 'b1', type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
          rawContent: 'Hello Alpha',
        },
      },
    });
    const docAId = docARes.data!.createDocument.id;
    const docASid = docARes.data!.createDocument.sid;

    const docBRes = await client.mutate<{ createDocument: { id: string } }>({
      mutation: gql`
        mutation CreateDocB($input: CreateDocumentInput!) {
          createDocument(createDocumentInput: $input) {
            id
          }
        }
      `,
      variables: {
        input: {
          name: 'Beta Notes',
          projectId: runtime.projectId,
          rawContent: 'Beta body',
        },
      },
    });
    const docBId = docBRes.data!.createDocument.id;

    await client.mutate({
      mutation: gql`
        mutation LinkAndBookmark($src: String!, $proj: String!, $targets: [String!]!) {
          syncDocumentLinks(sourceId: $src, projectId: $proj, newTargetIds: $targets)
          toggleBookmark(documentId: $src)
        }
      `,
      variables: { src: docAId, proj: runtime.projectId, targets: [docBId] },
    });

    const graphAndLinks = await client.query<{
      documentBySid: { id: string; name: string };
      documentBacklinks: Array<{ id: string }>;
      documentOutgoingLinks: Array<{ id: string }>;
      documentGraph: { nodes: Array<{ id: string }>; edges: Array<{ sourceId: string; targetId: string }> };
      myBookmarks: Array<{ documentId: string; document: { id: string; name: string } }>;
    }>({
      query: gql`
        query GraphAndBookmarks($wsId: String!, $projId: String!, $docA: String!, $docB: String!, $sid: Int!) {
          documentBySid(sid: $sid) { id name }
          documentOutgoingLinks(documentId: $docA) { id }
          documentBacklinks(documentId: $docB) { id }
          documentGraph(workspaceId: $wsId, projectId: $projId) {
            nodes { id }
            edges { sourceId targetId }
          }
          myBookmarks(projectId: $projId) {
            documentId
            document { id name }
          }
        }
      `,
      variables: {
        wsId: runtime.workspaceId,
        projId: runtime.projectId,
        docA: docAId,
        docB: docBId,
        sid: docASid,
      },
    });
    expect(graphAndLinks.data?.documentBySid.id).toBe(docAId);
    expect(graphAndLinks.data?.documentOutgoingLinks[0]?.id).toBe(docBId);
    expect(graphAndLinks.data?.documentBacklinks[0]?.id).toBe(docAId);
    expect(graphAndLinks.data?.documentGraph.edges.length).toBeGreaterThanOrEqual(1);
    expect(graphAndLinks.data?.myBookmarks[0]?.document.id).toBe(docAId);

    const shareLinkRes = await client.mutate<{ generateShareLink: string }>({
      mutation: gql`
        mutation ShareDoc($id: String!) {
          generateShareLink(id: $id)
        }
      `,
      variables: { id: docAId },
    });
    const rawShareLink = shareLinkRes.data!.generateShareLink;
    const shareToken = rawShareLink.includes('/')
      ? rawShareLink.slice(rawShareLink.lastIndexOf('/') + 1)
      : rawShareLink;
    const pubDoc = await client.query<{ publicDocument: { id: string; isPublic: boolean } | null }>({
      query: gql`
        query GetPublicDoc($token: String!) {
          publicDocument(shareToken: $token) { id isPublic }
        }
      `,
      variables: { token: shareToken },
    });
    expect(pubDoc.data?.publicDocument?.id).toBe(docAId);

    const movedFolderRes = await client.mutate<{
      moveDocument: { id: string };
      renameDocument: { id: string; name: string };
      updateDocument: { id: string; name: string };
    }>({
      mutation: gql`
        mutation UpdateDocOps($id: ID!, $strId: String!, $rename: RenameDocumentInput!, $update: UpdateDocumentInput!) {
          moveDocument(id: $strId, folderId: null) { id }
          renameDocument(renameDocumentInput: $rename) { id name }
          updateDocument(updateDocumentInput: $update) { id name }
        }
      `,
      variables: {
        id: docBId,
        strId: docBId,
        rename: { id: docBId, name: 'Beta Renamed' },
        update: { id: docBId, name: 'Beta Updated', rawContent: 'Beta v2' },
      },
    });
    expect(movedFolderRes.data?.updateDocument.name).toBe('Beta Updated');

    await client.mutate({
      mutation: gql`
        mutation ReorderAndTrashDoc($wsId: String!, $id: String!) {
          reorderDocuments(workspaceId: $wsId, input: [{ id: $id, order: 1 }]) { id }
          removeDocument(id: $id) { id }
          restoreDocument(id: $id) { id }
        }
      `,
      variables: { wsId: runtime.workspaceId, id: docBId },
    });

    const docsList = await client.query<{
      myDocuments: Array<{ id: string }>;
      document: { id: string };
    }>({
      query: gql`
        query ListAndGetDocs($wsId: String!, $projId: String!, $id: String!) {
          myDocuments(workspaceId: $wsId, projectId: $projId) { id }
          document(id: $id) { id }
        }
      `,
      variables: { wsId: runtime.workspaceId, projId: runtime.projectId, id: docAId },
    });
    expect(docsList.data?.document.id).toBe(docAId);
    expect(docsList.data?.myDocuments.length).toBeGreaterThanOrEqual(2);

    await client.mutate({
      mutation: gql`
        mutation RevokeAndSyncBlocks($id: String!, $syncInput: SyncDocumentBlocksInput!) {
          revokeShareLink(id: $id)
          syncDocumentBlocks(input: $syncInput) { id version }
        }
      `,
      variables: {
        id: docAId,
        syncInput: {
          docId: docAId,
          clientVersion: 1,
          changes: [{ id: 'b2', type: 'paragraph', content: [{ type: 'text', text: 'Synced' }] }],
        },
      },
    });
  });

  it('executes ThoughtsBoard, BoardElements, Fokera, ThoughtBubble, Kanban, Uploads, Search, Trash, Notifications, API Keys, Presence, and Sync operations', async () => {
    const boardRes = await client.query<{
      thoughtsBoard: { id: string; fokeras: Array<{ id: string }>; bubbles: Array<{ id: string }> };
      personalThoughtsBoard: { id: string };
    }>({
      query: gql`
        query LoadBoards($projectId: ID!) {
          thoughtsBoard(projectId: $projectId) {
            id
            fokeras { id }
            bubbles { id }
          }
          personalThoughtsBoard { id }
        }
      `,
      variables: { projectId: runtime.projectId },
    });
    const boardId = boardRes.data!.thoughtsBoard.id;
    const personalBoardId = boardRes.data!.personalThoughtsBoard.id;

    const opsRes = await client.mutate<{
      applyBoardOps: { seq: number; accepted: Array<{ id: string }> };
    }>({
      mutation: gql`
        mutation ApplyOps($boardId: ID!, $ops: [BoardElementOpInput!]!) {
          applyBoardOps(boardId: $boardId, ops: $ops) {
            seq
            accepted { id }
          }
        }
      `,
      variables: {
        boardId,
        ops: [
          {
            id: 'el_rect_1',
            type: 'rectangle',
            index: 'a0',
            data: { x: 10, y: 20, width: 100, height: 60 },
            version: 1,
            versionNonce: 11,
            isDeleted: false,
          },
        ],
      },
    });
    expect(opsRes.data?.applyBoardOps.accepted[0]?.id).toBe('el_rect_1');

    const bubbleAndFokera = await client.mutate<{
      createThoughtBubble: { id: string };
      createFokera: { id: string };
    }>({
      mutation: gql`
        mutation CreateCanvasEntities($boardId: ID!) {
          createThoughtBubble(thoughtsBoardId: $boardId, positionX: 10, positionY: 10, label: "Cluster") {
            id
          }
          createFokera(thoughtsBoardId: $boardId, positionX: 50, positionY: 60, name: "Idea One") {
            id
          }
        }
      `,
      variables: { boardId },
    });
    const bubbleId = bubbleAndFokera.data!.createThoughtBubble.id;
    const fokeraId = bubbleAndFokera.data!.createFokera.id;

    await client.mutate({
      mutation: gql`
        mutation MutateCanvas($bubbleId: ID!, $fokeraId: ID!, $boardId: ID!) {
          updateThoughtBubble(id: $bubbleId, label: "Cluster 2", color: "#333333") { id }
          updateFokeraPosition(id: $fokeraId, positionX: 80, positionY: 90, thoughtBubbleId: $bubbleId) { id }
          updateBoardStrings(boardId: $boardId, strings: [{ id: "s1", fromFokeraId: $fokeraId, toFokeraId: $fokeraId }]) { id }
          updateBoardPresence(input: { boardId: $boardId, cursorX: 1, cursorY: 2, selectedIds: [] }) { boardId }
        }
      `,
      variables: { bubbleId, fokeraId, boardId },
    });

    const boardRead = await client.query<{
      boardElements: Array<{ id: string }>;
      myFokeras: Array<{ id: string; thoughtBubble: { id: string } | null; thoughtsBoard: { id: string } }>;
    }>({
      query: gql`
        query ReadCanvas($boardId: ID!, $wsId: String!) {
          boardElements(boardId: $boardId) { id }
          myFokeras(workspaceId: $wsId) {
            id
            thoughtBubble { id }
            thoughtsBoard { id }
          }
        }
      `,
      variables: { boardId, wsId: runtime.workspaceId },
    });
    expect(boardRead.data?.boardElements.length).toBeGreaterThanOrEqual(1);
    expect(boardRead.data?.myFokeras.some((f) => f.id === fokeraId)).toBe(true);

    const colRes = await client.mutate<{ createKanbanColumn: { id: string } }>({
      mutation: gql`
        mutation CreateCol($projectId: String!) {
          createKanbanColumn(name: "In Review", projectId: $projectId) { id }
        }
      `,
      variables: { projectId: runtime.projectId },
    });
    const colId = colRes.data!.createKanbanColumn.id;

    const ticketRes = await client.mutate<{
      createKanbanTicket: { id: string; author: { id: string } };
    }>({
      mutation: gql`
        mutation CreateTicket($input: CreateTicketInput!) {
          createKanbanTicket(input: $input) {
            id
            author { id }
          }
        }
      `,
      variables: {
        input: {
          title: 'Wire Apollo Link',
          projectId: runtime.projectId,
          priority: 'HIGH',
          assigneeIds: [runtime.userId],
        },
      },
    });
    const ticketId = ticketRes.data!.createKanbanTicket.id;

    const docs = await runtime.kernel.executeQuery<Array<{ id: string }>>(
      'documents.list',
      { workspaceId: runtime.workspaceId, projectId: runtime.projectId },
      runtime.actor,
    );
    const linkedDocId = docs[0]!.id;

    await client.mutate({
      mutation: gql`
        mutation EnrichTicket($ticketId: ID!, $docId: ID!, $fokeraId: ID!, $userId: ID!) {
          addTicketComment(input: { ticketId: $ticketId, content: "Looks solid" }) { id author { id } }
          linkDocumentToTicket(ticketId: $ticketId, documentId: $docId)
          linkFokeraToTicket(ticketId: $ticketId, fokeraId: $fokeraId)
          toggleTicketWatcher(ticketId: $ticketId, userId: $userId)
        }
      `,
      variables: { ticketId, docId: linkedDocId, fokeraId, userId: runtime.userId },
    });

    const ticketDetail = await client.query<{
      kanbanTicket: {
        id: string;
        commentCount: number;
        comments: Array<{ content: string; author: { id: string } }>;
        assignees: Array<{ id: string }>;
        documentLinks: Array<{ document: { id: string } }>;
        fokeraLinks: Array<{ fokera: { id: string } }>;
        watchers: Array<{ user: { id: string } }>;
      };
      kanbanColumns: Array<{ id: string; tickets: Array<{ id: string }> }>;
    }>({
      query: gql`
        query TicketDetail($id: String!, $projectId: String!) {
          kanbanTicket(id: $id) {
            id
            commentCount
            comments { content author { id } }
            assignees { id }
            documentLinks { document { id } }
            fokeraLinks { fokera { id } }
            watchers { user { id } }
          }
          kanbanColumns(projectId: $projectId) {
            id
            tickets { id }
          }
        }
      `,
      variables: { id: ticketId, projectId: runtime.projectId },
    });
    expect(ticketDetail.data?.kanbanTicket.comments[0]?.content).toBe('Looks solid');
    expect(ticketDetail.data?.kanbanTicket.documentLinks[0]?.document.id).toBe(linkedDocId);
    expect(ticketDetail.data?.kanbanTicket.fokeraLinks[0]?.fokera.id).toBe(fokeraId);
    expect(ticketDetail.data?.kanbanTicket.watchers[0]?.user.id).toBe(runtime.userId);
    expect(ticketDetail.data?.kanbanColumns.some((c) => c.id === colId)).toBe(true);

    const uploadUrlRes = await client.mutate<{
      getUploadUrl: { key: string; uploadUrl: string; token: string };
    }>({
      mutation: gql`
        mutation GetUpload($wsId: String!) {
          getUploadUrl(
            filename: "diagram.png"
            mimeType: "image/png"
            size: 16
            context: DOCUMENT_ATTACHMENT
            workspaceId: $wsId
          ) {
            key
            uploadUrl
            token
          }
        }
      `,
      variables: { wsId: runtime.workspaceId },
    });
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
    await runtime.blobs.putObject('attachments', uploadUrlRes.data!.getUploadUrl.key, pngBytes, 'image/png');
    const confirmRes = await client.mutate<{ confirmUpload: { id: string; user: { id: string } } }>({
      mutation: gql`
        mutation Confirm($key: String!, $docId: String!, $projId: String!) {
          confirmUpload(
            key: $key
            context: DOCUMENT_ATTACHMENT
            filename: "diagram.png"
            mimeType: "image/png"
            size: 16
            documentId: $docId
            projectId: $projId
          ) {
            id
            user { id }
          }
        }
      `,
      variables: {
        key: uploadUrlRes.data!.getUploadUrl.key,
        docId: linkedDocId,
        projId: runtime.projectId,
      },
    });
    const uploadId = confirmRes.data!.confirmUpload.id;
    await client.mutate({
      mutation: gql`
        mutation UploadLifecycle($id: ID!) {
          updateUpload(input: { id: $id, filename: "diagram-v2.png" }) { id filename }
          deleteUpload(id: $id)
          restoreUpload(id: $id)
        }
      `,
      variables: { id: uploadId },
    });

    const searchAndTrash = await client.query<{
      searchWorkspace: Array<{ id: string; title: string }>;
      workspaceContext: { active_workspace: { id: string } | null };
      documentAttachments: Array<{ id: string }>;
      projectAttachments: Array<{ id: string }>;
      deletedDocuments: Array<{ id: string }>;
      deletedFolders: Array<{ id: string }>;
      deletedProjects: Array<{ id: string }>;
      deletedUploads: Array<{ id: string }>;
    }>({
      query: gql`
        query SearchAndTrash($wsId: String!, $docId: ID!, $projId: ID!) {
          searchWorkspace(query: "Alpha", workspaceId: $wsId) { id title }
          workspaceContext { active_workspace { id } }
          documentAttachments(documentId: $docId) { id }
          projectAttachments(projectId: $projId) { id }
          deletedDocuments(workspaceId: $wsId) { id }
          deletedFolders(workspaceId: $wsId) { id }
          deletedProjects(workspaceId: $wsId) { id }
          deletedUploads(workspaceId: $wsId) { id }
        }
      `,
      variables: { wsId: runtime.workspaceId, docId: linkedDocId, projId: runtime.projectId },
    });
    expect(searchAndTrash.data?.searchWorkspace.length).toBeGreaterThanOrEqual(1);
    expect(searchAndTrash.data?.documentAttachments[0]?.id).toBe(uploadId);
    expect(searchAndTrash.data?.projectAttachments[0]?.id).toBe(uploadId);

    const apiKeyRes = await client.mutate<{
      createApiKey: { id: string; key: string };
      generateWsToken: string;
    }>({
      mutation: gql`
        mutation CreateKeyAndToken {
          createApiKey(input: { name: "CLI Test", readOnly: false }) { id key }
          generateWsToken
        }
      `,
    });
    expect(apiKeyRes.data?.createApiKey.key.startsWith('lyx_live_')).toBe(true);
    expect(apiKeyRes.data?.generateWsToken).toBe('local-ws-token');

    const keysAndSync = await client.query<{
      apiKeys: Array<{ id: string }>;
      syncStatus: { workspaceId: string; deviceId: string; latestServerSeq: number };
      pullSyncChanges: { workspaceId: string; changes: unknown[] };
      getNotifications: Array<{ id: string }>;
    }>({
      query: gql`
        query KeysSyncNotifs($wsId: String!, $deviceId: String!, $userId: ID!) {
          apiKeys { id }
          syncStatus(workspaceId: $wsId, deviceId: $deviceId) {
            workspaceId
            deviceId
            latestServerSeq
          }
          pullSyncChanges(workspaceId: $wsId, deviceId: $deviceId, sinceSeq: 0, limit: 10) {
            workspaceId
            changes { id }
          }
          getNotifications(userId: $userId) { id }
        }
      `,
      variables: {
        wsId: runtime.workspaceId,
        deviceId: runtime.deviceId,
        userId: runtime.userId,
      },
    });
    expect(keysAndSync.data?.apiKeys.some((k) => k.id === apiKeyRes.data!.createApiKey.id)).toBe(true);
    expect(keysAndSync.data?.syncStatus.workspaceId).toBe(runtime.workspaceId);

    const presenceRes = await client.mutate<{
      updatePresence: { lockedBy: string | null };
      removePresence: { lockedBy: string | null };
    }>({
      mutation: gql`
        mutation PresenceCycle($docId: ID!, $docIdStr: String!) {
          updatePresence(input: { docId: $docId, blockId: "blk-1", name: "Local" }) {
            lockedBy
          }
          removePresence(docId: $docIdStr) {
            lockedBy
          }
        }
      `,
      variables: { docId: linkedDocId, docIdStr: linkedDocId },
    });
    expect(presenceRes.data?.removePresence.lockedBy).toBeNull();

    const presenceStore = new LocalPresenceStore();
    await presenceStore.update(runtime.events, 'doc-lock', 'u1', '', 'User 1');
    expect(presenceStore.getLockOwner('doc-lock')).toBe('u1');
    await presenceStore.remove(runtime.events, 'doc-lock', 'u1');
    expect(presenceStore.getLockOwner('doc-lock')).toBeNull();

    await client.mutate({
      mutation: gql`
        mutation CanvasExtras($fokeraId: ID!, $bubbleId: ID!, $personalBoardId: ID!) {
          updateFokeraName(id: $fokeraId, name: "Idea Two") { id }
          updateFokeraContent(id: $fokeraId, content: { text: "body" }) { id }
          updateFokeraSize(id: $fokeraId, width: 220, height: 140) { id }
          updateFokeraColor(id: $fokeraId, color: "#112233") { id }
          assignFokeraToBubble(fokeraId: $fokeraId, bubbleId: $bubbleId) { id }
          updateThoughtBubblePosition(id: $bubbleId, positionX: 15, positionY: 25) { id }
          updateThoughtBubbleSize(id: $bubbleId, width: 320, height: 240) { id }
          toggleBoardPublic(boardId: $personalBoardId, isPublic: true) { id isPublic shareToken }
        }
      `,
      variables: { fokeraId, bubbleId, personalBoardId },
    });

    await client.mutate({
      mutation: gql`
        mutation KanbanExtras($ticketId: ID!, $docId: ID!, $fokeraId: ID!, $colId: ID!, $uploadId: ID!, $projId: String!) {
          updateKanbanColumn(id: $colId, name: "Reviewing", color: "#445566") { id }
          moveKanbanColumn(id: $colId, position: 1) { id }
          updateKanbanTicket(input: { id: $ticketId, title: "Wire Apollo Link v2", priority: URGENT }) { id }
          moveKanbanTicket(input: { id: $ticketId, status: $colId, position: 0 }) { id }
          addTicketAttachment(ticketId: $ticketId, uploadId: $uploadId)
          removeTicketAttachment(ticketId: $ticketId, uploadId: $uploadId)
          unlinkDocumentFromTicket(ticketId: $ticketId, documentId: $docId)
          unlinkFokeraFromTicket(ticketId: $ticketId, fokeraId: $fokeraId)
          clearCompletedTickets(projectId: $projId)
        }
      `,
      variables: { ticketId, docId: linkedDocId, fokeraId, colId, uploadId, projId: runtime.projectId },
    });

    const createdNotif = await runtime.kernel.executeCommand<{ id: string }>(
      'notifications.create',
      {
        userId: runtime.userId,
        actorId: runtime.userId,
        type: 'info',
        message: 'Local notification test',
        action: 'updated',
      },
      runtime.actor,
    );
    await client.mutate({
      mutation: gql`
        mutation MarkOneRead($id: ID!) {
          markNotificationAsRead(id: $id) { id read }
        }
      `,
      variables: { id: createdNotif.id },
    });

    const extraQueries = await client.query<{
      resolveResource: { id: string } | null;
      queryPlugin: unknown;
    }>({
      query: gql`
        query ExtraQueries($wsId: String!, $projId: String!) {
          resolveResource(hint: "Alpha", type: "document", projectId: $projId, workspaceId: $wsId) { id }
          queryPlugin(pluginId: "core.projects", query: "projects.listMine", input: { workspaceId: $wsId })
        }
      `,
      variables: { wsId: runtime.workspaceId, projId: runtime.projectId },
    });
    expect(extraQueries.data?.queryPlugin).toBeDefined();

    const upload2Url = await client.mutate<{ getUploadUrl: { key: string } }>({
      mutation: gql`
        mutation GetUpload2($wsId: String!) {
          getUploadUrl(
            filename: "trash-me.png"
            mimeType: "image/png"
            size: 16
            context: DOCUMENT_ATTACHMENT
            workspaceId: $wsId
          ) {
            key
          }
        }
      `,
      variables: { wsId: runtime.workspaceId },
    });
    await runtime.blobs.putObject('attachments', upload2Url.data!.getUploadUrl.key, pngBytes, 'image/png');
    const confirm2Res = await client.mutate<{ confirmUpload: { id: string } }>({
      mutation: gql`
        mutation Confirm2($key: String!, $docId: String!, $projId: String!) {
          confirmUpload(
            key: $key
            context: DOCUMENT_ATTACHMENT
            filename: "trash-me.png"
            mimeType: "image/png"
            size: 16
            documentId: $docId
            projectId: $projId
          ) {
            id
          }
        }
      `,
      variables: {
        key: upload2Url.data!.getUploadUrl.key,
        docId: linkedDocId,
        projId: runtime.projectId,
      },
    });
    const upload2Id = confirm2Res.data!.confirmUpload.id;

    await client.mutate({
      mutation: gql`
        mutation CleanupEverything($keyId: String!, $userId: ID!, $ticketId: ID!, $colId: ID!, $fokeraId: ID!, $bubbleId: ID!, $boardId: ID!, $uploadId: ID!, $wsId: String!) {
          revokeApiKey(id: $keyId)
          markAllNotificationsAsRead(userId: $userId)
          deleteKanbanTicket(id: $ticketId)
          deleteKanbanColumn(id: $colId)
          deleteFokera(id: $fokeraId, boardId: $boardId, strings: [])
          deleteThoughtBubble(id: $bubbleId, deleteFokeras: false)
          deleteUpload(id: $uploadId)
          hardDeleteUpload(id: $uploadId)
          pushSyncMutations(input: { workspaceId: $wsId, deviceId: "test-gql-device-1", mutations: [] }) { cursorSeq }
        }
      `,
      variables: {
        keyId: apiKeyRes.data!.createApiKey.id,
        userId: runtime.userId,
        ticketId,
        colId,
        fokeraId,
        bubbleId,
        boardId,
        uploadId: upload2Id,
        wsId: runtime.workspaceId,
      },
    });
  });

  it('delivers live subscriptions over runtime.events and tears down cleanly on unsubscribe', async () => {
    const receivedDocEvents: Array<{ documentId: string; documentName: string }> = [];
    const sub = client
      .subscribe<{
        documentUpdated: { documentId: string; documentName: string };
      }>({
        query: gql`
          subscription OnDocUpdated($documentId: String!) {
            documentUpdated(documentId: $documentId) {
              documentId
              documentName
            }
          }
        `,
        variables: { documentId: 'doc_live_1' },
      })
      .subscribe((result) => {
        if (result.data?.documentUpdated) {
          receivedDocEvents.push(result.data.documentUpdated);
        }
      });

    await new Promise((resolve) => setTimeout(resolve, 25));

    await runtime.events.publish('documentUpdated', {
      documentUpdated: {
        documentId: 'doc_other',
        updatedBy: runtime.userId,
        documentName: 'Ignored',
        updatedByName: 'Local',
      },
    });
    await runtime.events.publish('documentUpdated', {
      documentUpdated: {
        documentId: 'doc_live_1',
        updatedBy: runtime.userId,
        documentName: 'Matched',
        updatedByName: 'Local',
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(receivedDocEvents).toEqual([
      {
        __typename: 'DocumentUpdatedEvent',
        documentId: 'doc_live_1',
        documentName: 'Matched',
      },
    ]);

    sub.unsubscribe();
    await new Promise((resolve) => setTimeout(resolve, 25));

    await runtime.events.publish('documentUpdated', {
      documentUpdated: {
        documentId: 'doc_live_1',
        updatedBy: runtime.userId,
        documentName: 'AfterUnsub',
        updatedByName: 'Local',
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(receivedDocEvents).toHaveLength(1);

    const boardRes = await client.query<{ thoughtsBoard: { id: string } }>({
      query: gql`
        query SubBoard($projectId: ID!) {
          thoughtsBoard(projectId: $projectId) { id }
        }
      `,
      variables: { projectId: runtime.projectId },
    });
    const boardId = boardRes.data!.thoughtsBoard.id;

    const notifHits: string[] = [];
    const presenceHits: Array<string | null> = [];
    const boardOpsHits: number[] = [];
    const boardPresenceHits: string[] = [];

    const notifSub = client
      .subscribe<{ onNotification: { id: string } }>({
        query: gql`
          subscription WatchNotif($userId: ID!) {
            onNotification(userId: $userId) { id }
          }
        `,
        variables: { userId: runtime.userId },
      })
      .subscribe((r) => {
        if (r.data?.onNotification) {
          notifHits.push(r.data.onNotification.id);
        }
      });

    const presenceSub = client
      .subscribe<{ presenceChanged: { lockedBy: string | null } }>({
        query: gql`
          subscription WatchPresence($docId: String!) {
            presenceChanged(docId: $docId) { lockedBy }
          }
        `,
        variables: { docId: 'doc_sub_p' },
      })
      .subscribe((r) => {
        if (r.data?.presenceChanged) {
          presenceHits.push(r.data.presenceChanged.lockedBy);
        }
      });

    const opsSub = client
      .subscribe<{ boardOps: { seq: number } }>({
        query: gql`
          subscription WatchBoardOps($boardId: ID!) {
            boardOps(boardId: $boardId) { seq }
          }
        `,
        variables: { boardId },
      })
      .subscribe((r) => {
        if (r.data?.boardOps) {
          boardOpsHits.push(r.data.boardOps.seq);
        }
      });

    const bpSub = client
      .subscribe<{ boardPresence: { userId: string } }>({
        query: gql`
          subscription WatchBoardPresence($boardId: ID!) {
            boardPresence(boardId: $boardId) { userId }
          }
        `,
        variables: { boardId },
      })
      .subscribe((r) => {
        if (r.data?.boardPresence) {
          boardPresenceHits.push(r.data.boardPresence.userId);
        }
      });

    await new Promise((resolve) => setTimeout(resolve, 25));

    await runtime.events.publish('onNotification', {
      onNotification: {
        id: 'n_live',
        userId: runtime.userId,
        actorId: runtime.userId,
        actorName: 'Local',
        type: 'info',
        message: 'hi',
        read: false,
        createdAt: new Date(),
      },
    });
    await runtime.events.publish('presenceChanged', {
      presenceChanged: {
        docId: 'doc_sub_p',
        activeUsers: [],
        lockedBy: runtime.userId,
        lockedByName: 'Local',
        locks: [],
      },
    });
    await runtime.events.publish('boardOps', {
      boardOps: { boardId, seq: 99, actorId: runtime.userId, elements: [] },
    });
    await runtime.events.publish('boardPresence', {
      boardPresence: {
        boardId,
        userId: runtime.userId,
        name: 'Local',
        color: '#000',
        cursor: null,
        selectedIds: [],
        updatedAt: Date.now(),
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(notifHits).toEqual(['n_live']);
    expect(presenceHits).toEqual([runtime.userId]);
    expect(boardOpsHits).toEqual([99]);
    expect(boardPresenceHits).toEqual([runtime.userId]);

    notifSub.unsubscribe();
    presenceSub.unsubscribe();
    opsSub.unsubscribe();
    bpSub.unsubscribe();
  });
});
