import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Module,
  createParamDecorator,
  type DynamicModule,
  type INestApplication,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Test, type TestingModule } from '@nestjs/testing';
import { createId } from '@paralleldrive/cuid2';
import type { NextFunction, Request, Response } from 'express';
import { createClient, type Client } from 'graphql-ws';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import WebSocket from 'ws';
import {
  BoardType,
  type ClockPort,
  type IdGeneratorPort,
  type LoggerPort,
  type SyncChangeEntity,
} from '@logyx/core';
import { createSqlitePersistence } from '@logyx/adapter-sqlite';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import { CloudSyncChangeOutboxAdapter } from '../src/core/cloud-sync-outbox.adapter.js';
import { CORE_PERSISTENCE_HANDLE } from '../src/core/core.tokens.js';
import { Prisma8Service } from '../src/prisma8.service.js';
import { pubSub } from '../src/pubsub.js';

interface TestUserRecord {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

interface TestUserSession {
  readonly user: TestUserRecord;
  readonly session: {
    readonly id: string;
    readonly userId: string;
    readonly activeOrganizationId: string;
    readonly expiresAt: Date;
    readonly token: string;
    readonly createdAt: Date;
  };
}

interface BoardElementDto {
  readonly id: string;
  readonly thoughtsBoardId: string;
  readonly type: string;
  readonly parentId: string | null;
  readonly index: string;
  readonly data: Record<string, unknown>;
  readonly version: number;
  readonly versionNonce: number;
  readonly seq: number;
  readonly isDeleted: boolean;
}

interface BoardOpsEventDto {
  readonly boardId: string;
  readonly seq: number;
  readonly actorId: string;
  readonly clientId: string | null;
  readonly elements: BoardElementDto[];
}

interface BoardPresenceEventDto {
  readonly boardId: string;
  readonly userId: string;
  readonly clientId: string | null;
  readonly name: string;
  readonly color: string;
  readonly cursor: { readonly x: number; readonly y: number } | null;
  readonly selectedIds: string[];
  readonly updatedAt: number;
}

interface GraphQLResponse<T> {
  readonly data?: T;
  readonly errors?: ReadonlyArray<{
    readonly message: string;
    readonly extensions?: Record<string, unknown>;
  }>;
}

interface SessionAugmentedRequest extends Request {
  user?: TestUserRecord;
  session?: TestUserSession;
}

const WS_USER_A: TestUserRecord = {
  id: 'user-collab-a',
  name: 'Alice',
  email: 'alice@collab.test',
  emailVerified: true,
};

const WS_USER_B: TestUserRecord = {
  id: 'user-collab-b',
  name: 'Bob',
  email: 'bob@collab.test',
  emailVerified: true,
};

const WORKSPACE_ID = 'org-collab-1';
const PROJECT_ID = 'proj-collab-1';
const BOARD_ID = 'board-collab-1';
const CLIENT_A_ID = 'client-a-web';
const CLIENT_B_ID = 'client-b-desktop';

const SESSIONS = new Map<string, TestUserSession>([
  [
    WS_USER_A.id,
    {
      user: WS_USER_A,
      session: {
        id: 'sess-a',
        userId: WS_USER_A.id,
        activeOrganizationId: WORKSPACE_ID,
        expiresAt: new Date(Date.now() + 3_600_000),
        token: 'tok-a',
        createdAt: new Date(),
      },
    },
  ],
  [
    WS_USER_B.id,
    {
      user: WS_USER_B,
      session: {
        id: 'sess-b',
        userId: WS_USER_B.id,
        activeOrganizationId: WORKSPACE_ID,
        expiresAt: new Date(Date.now() + 3_600_000),
        token: 'tok-b',
        createdAt: new Date(),
      },
    },
  ],
]);

// Jest 29 VM modules cannot execute CJS require() of ESM @nestjs/common inside
// @nestjs/throttler@6.8.0. Mirror @nestjs/throttler's metadata + getTracker +
// in-memory hit window so GqlThrottlerGuard and @Throttle limits execute for real.
const THROTTLER_OPTIONS_TOKEN = 'THROTTLER:MODULE_OPTIONS';
const THROTTLER_LIMIT_KEY = 'THROTTLER:LIMIT';
const THROTTLER_TTL_KEY = 'THROTTLER:TTL';

interface MockThrottlerConfig {
  readonly name?: string;
  readonly ttl: number;
  readonly limit: number;
}

class MockThrottlerException extends HttpException {
  public constructor() {
    super('ThrottlerException: Too Many Requests', HttpStatus.TOO_MANY_REQUESTS);
  }
}

jest.unstable_mockModule('@nestjs/throttler', () => {
  const Throttle = (
    options: Record<string, { readonly limit: number; readonly ttl: number }>,
  ): MethodDecorator & ClassDecorator => {
    const decorator = (
      target: object,
      _propertyKey?: string | symbol,
      descriptor?: PropertyDescriptor,
    ): PropertyDescriptor | void => {
      const metaTarget = descriptor ? (descriptor.value as object) : target;
      for (const [name, cfg] of Object.entries(options)) {
        Reflect.defineMetadata(`${THROTTLER_LIMIT_KEY}${name}`, cfg.limit, metaTarget);
        Reflect.defineMetadata(`${THROTTLER_TTL_KEY}${name}`, cfg.ttl, metaTarget);
      }
      return descriptor;
    };
    return decorator as MethodDecorator & ClassDecorator;
  };

  class MockThrottlerModule {
    public static forRoot(options: MockThrottlerConfig[]): DynamicModule {
      @Module({
        providers: [
          {
            provide: THROTTLER_OPTIONS_TOKEN,
            useValue: options,
          },
        ],
        exports: [THROTTLER_OPTIONS_TOKEN],
      })
      class ThrottlerConfigModule {}
      return {
        module: ThrottlerConfigModule,
        global: true,
      };
    }
  }

  class MockThrottlerGuard {
    private readonly hits = new Map<string, { count: number; expiresAt: number }>();

    public constructor(
      @Inject(THROTTLER_OPTIONS_TOKEN)
      protected readonly options: MockThrottlerConfig[],
    ) {}

    public getRequestResponse(context: ExecutionContext): {
      req: Record<string, unknown>;
      res: Record<string, unknown>;
    } {
      const http = context.switchToHttp();
      return { req: http.getRequest(), res: http.getResponse() };
    }

    protected async getTracker(req: Record<string, unknown>): Promise<string> {
      return typeof req.ip === 'string' && req.ip.length > 0
        ? req.ip
        : '127.0.0.1';
    }

    protected async throwThrottlingException(): Promise<void> {
      throw new MockThrottlerException();
    }

    public async canActivate(context: ExecutionContext): Promise<boolean> {
      const cfg = Array.isArray(this.options) ? this.options[0] : undefined;
      if (!cfg) return true;
      const name = cfg.name ?? 'default';
      const handler = context.getHandler();
      const cls = context.getClass();
      const limit =
        (Reflect.getMetadata(`${THROTTLER_LIMIT_KEY}${name}`, handler) as number | undefined) ??
        (Reflect.getMetadata(`${THROTTLER_LIMIT_KEY}${name}`, cls) as number | undefined) ??
        cfg.limit;
      const ttl =
        (Reflect.getMetadata(`${THROTTLER_TTL_KEY}${name}`, handler) as number | undefined) ??
        (Reflect.getMetadata(`${THROTTLER_TTL_KEY}${name}`, cls) as number | undefined) ??
        cfg.ttl;

      const { req } = this.getRequestResponse(context);
      const tracker = await this.getTracker(req);
      const key = `${cls.name}:${handler.name}:${name}:${tracker}`;
      const now = Date.now();
      const existing = this.hits.get(key);
      if (!existing || existing.expiresAt <= now) {
        this.hits.set(key, { count: 1, expiresAt: now + ttl });
        return true;
      }
      existing.count += 1;
      if (existing.count > limit) {
        await this.throwThrottlingException();
      }
      return true;
    }
  }

  return {
    Throttle,
    SkipThrottle: () => () => undefined,
    ThrottlerModule: MockThrottlerModule,
    ThrottlerGuard: MockThrottlerGuard,
    ThrottlerException: MockThrottlerException,
  };
});

// Supply a working @Session() param decorator for the mocked Better Auth module
// so HTTP GraphQL mutations and WS subscriptions receive req.session.
jest.unstable_mockModule('@thallesp/nestjs-better-auth', () => {
  const Session = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
    const contextType = ctx.getType() as string;
    if (contextType === 'graphql') {
      const req = GqlExecutionContext.create(ctx).getContext<{
        req?: SessionAugmentedRequest;
      }>()?.req;
      return req?.session;
    }
    const req = ctx.switchToHttp().getRequest<SessionAugmentedRequest>();
    return req?.session;
  });

  return {
    AuthModule: {
      forRoot: jest.fn(() => ({ module: class MockAuthModule {} })),
    },
    AuthGuard: class MockAuthGuard {
      public canActivate(): boolean {
        return true;
      }
    },
    Session,
    AllowAnonymous: () => () => undefined,
    AUTH_MODULE_OPTIONS_KEY: Symbol.for('AUTH_MODULE_OPTIONS'),
  };
});

const clockAdapter: ClockPort = { now: () => new Date() };
const idGeneratorAdapter: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => randomUUID(),
};

function createTestLoggerPort(context: string): LoggerPort {
  const logger = new Logger(context);
  return {
    debug: (message, meta) => logger.debug(`${message} ${JSON.stringify(meta ?? {})}`),
    info: (message, meta) => logger.log(`${message} ${JSON.stringify(meta ?? {})}`),
    warn: (message, meta) => logger.warn(`${message} ${JSON.stringify(meta ?? {})}`),
    error: (message, meta) => logger.error(`${message} ${JSON.stringify(meta ?? {})}`),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx] ?? 0;
}

function isThrottled(status: number, body: GraphQLResponse<unknown>): boolean {
  if (status === 429) return true;
  return Boolean(
    body.errors?.some((err) => {
      const msg = err.message.toLowerCase();
      const extStatus = err.extensions?.status;
      return (
        msg.includes('too many requests') ||
        msg.includes('throttl') ||
        extStatus === 429
      );
    }),
  );
}

function canonicalElementSnapshot(
  elements: readonly BoardElementDto[],
): Array<{
  id: string;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  data: Record<string, unknown>;
}> {
  return [...elements]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((el) => ({
      id: el.id,
      version: el.version,
      versionNonce: el.versionNonce,
      isDeleted: el.isDeleted,
      data: el.data,
    }));
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(10);
  }
  throw new Error(`Timed out waiting for condition: ${label}`);
}

const BOARD_ELEMENT_FIELDS = `
  id
  thoughtsBoardId
  type
  parentId
  index
  data
  version
  versionNonce
  seq
  isDeleted
`;

const APPLY_BOARD_OPS_MUTATION = `
  mutation ApplyBoardOps($boardId: ID!, $ops: [BoardElementOpInput!]!, $clientId: String) {
    applyBoardOps(boardId: $boardId, ops: $ops, clientId: $clientId) {
      seq
      accepted { ${BOARD_ELEMENT_FIELDS} }
      rejected { ${BOARD_ELEMENT_FIELDS} }
    }
  }
`;

const UPDATE_PRESENCE_MUTATION = `
  mutation UpdateBoardPresence($input: UpdateBoardPresenceInput!) {
    updateBoardPresence(input: $input) {
      boardId
      userId
      clientId
      name
      color
      cursor { x y }
      selectedIds
      updatedAt
    }
  }
`;

const BOARD_ELEMENTS_QUERY = `
  query BoardElements($boardId: ID!, $sinceSeq: Int) {
    boardElements(boardId: $boardId, sinceSeq: $sinceSeq) {
      ${BOARD_ELEMENT_FIELDS}
    }
  }
`;

const GENERATE_WS_TOKEN_MUTATION = `
  mutation GenerateWsToken {
    generateWsToken
  }
`;

const PUSH_SYNC_MUTATIONS = `
  mutation PushSyncMutations($input: PushSyncMutationsInput!) {
    pushSyncMutations(input: $input) {
      workspaceId
      deviceId
      cursorSeq
      results {
        mutationId
        entityType
        entityId
        status
        resolution
        seq
        serverVersion
        resolvedPayload
      }
    }
  }
`;

const BOARD_OPS_SUBSCRIPTION = `
  subscription OnBoardOps($boardId: ID!) {
    boardOps(boardId: $boardId) {
      boardId
      seq
      actorId
      clientId
      elements { ${BOARD_ELEMENT_FIELDS} }
    }
  }
`;

const BOARD_PRESENCE_SUBSCRIPTION = `
  subscription OnBoardPresence($boardId: ID!) {
    boardPresence(boardId: $boardId) {
      boardId
      userId
      clientId
      name
      color
      cursor { x y }
      selectedIds
      updatedAt
    }
  }
`;

interface SubscribedWsClient {
  readonly client: Client;
  readonly clientId: string;
  readonly remoteOps: BoardOpsEventDto[];
  readonly remotePresence: BoardPresenceEventDto[];
  readonly opLatenciesMs: number[];
  readonly presenceLatenciesMs: number[];
  selfEchoCount: number;
  readonly elementCache: Map<string, BoardElementDto>;
  dispose: () => Promise<void>;
}

describe('Board Collaboration WS & Sync Storm (e2e)', () => {
  let app: INestApplication;
  let executor: NodeSqliteExecutor;
  let sqlite: ReturnType<typeof createSqlitePersistence>;
  let baseUrl = '';
  let wsUrl = '';

  const graphqlPost = async <T>(
    userId: string,
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<{ status: number; body: GraphQLResponse<T> }> => {
    const res = await request(
      app.getHttpServer() as Parameters<typeof request>[0],
    )
      .post('/graphql')
      .set('x-test-user-id', userId)
      .send({ query, variables });
    return { status: res.status, body: res.body as GraphQLResponse<T> };
  };

  const mintWsToken = async (userId: string): Promise<string> => {
    const res = await graphqlPost<{ generateWsToken: string }>(
      userId,
      GENERATE_WS_TOKEN_MUTATION,
    );
    if (res.status !== 200 || !res.body.data?.generateWsToken) {
      throw new Error(
        `Failed to mint WS token for ${userId}: ${JSON.stringify(res.body)}`,
      );
    }
    return res.body.data.generateWsToken;
  };

  const connectWsClient = async (
    userId: string,
    clientId: string,
    opSentAtMs: Map<string, number>,
    presenceSentAtMs: Map<string, number>,
  ): Promise<SubscribedWsClient> => {
    const token = await mintWsToken(userId);
    const remoteOps: BoardOpsEventDto[] = [];
    const remotePresence: BoardPresenceEventDto[] = [];
    const opLatenciesMs: number[] = [];
    const presenceLatenciesMs: number[] = [];
    const elementCache = new Map<string, BoardElementDto>();

    const client = createClient({
      url: wsUrl,
      webSocketImpl: WebSocket,
      connectionParams: { token },
      lazy: false,
      retryAttempts: 0,
    });

    const handle: SubscribedWsClient = {
      client,
      clientId,
      remoteOps,
      remotePresence,
      opLatenciesMs,
      presenceLatenciesMs,
      selfEchoCount: 0,
      elementCache,
      dispose: async () => {
        await client.dispose();
      },
    };

    let opsReady = false;
    let presenceReady = false;
    await new Promise<void>((resolve, reject) => {
      const onConnected = (): void => {
        if (opsReady && presenceReady) resolve();
      };
      const timeout = setTimeout(() => {
        reject(new Error(`WS subscriptions timed out for ${clientId}`));
      }, 5000);

      client.on('connected', () => {
        opsReady = true;
        presenceReady = true;
        clearTimeout(timeout);
        onConnected();
      });
      client.on('error', (err) => {
        clearTimeout(timeout);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });

    client.subscribe<{ boardOps: BoardOpsEventDto }>(
      { query: BOARD_OPS_SUBSCRIPTION, variables: { boardId: BOARD_ID } },
      {
        next: (msg) => {
          const ev = msg.data?.boardOps;
          if (!ev) return;
          if (ev.clientId === clientId) {
            handle.selfEchoCount += 1;
            return;
          }
          remoteOps.push(ev);
          const now = Date.now();
          for (const el of ev.elements) {
            elementCache.set(el.id, el);
            const sentKey = `${el.id}:${el.version}:${el.versionNonce}`;
            const sentAt = opSentAtMs.get(sentKey);
            if (sentAt !== undefined) {
              opLatenciesMs.push(now - sentAt);
            }
          }
        },
        error: () => undefined,
        complete: () => undefined,
      },
    );

    client.subscribe<{ boardPresence: BoardPresenceEventDto }>(
      { query: BOARD_PRESENCE_SUBSCRIPTION, variables: { boardId: BOARD_ID } },
      {
        next: (msg) => {
          const ev = msg.data?.boardPresence;
          if (!ev) return;
          if (ev.clientId === clientId) {
            handle.selfEchoCount += 1;
            return;
          }
          remotePresence.push(ev);
          if (ev.cursor) {
            const sentKey = `${ev.clientId}:${Math.round(ev.cursor.x)}:${Math.round(ev.cursor.y)}`;
            const sentAt = presenceSentAtMs.get(sentKey);
            if (sentAt !== undefined) {
              presenceLatenciesMs.push(Date.now() - sentAt);
            }
          }
        },
        error: () => undefined,
        complete: () => undefined,
      },
    );

    // Allow graphql-ws subscribe frames to register async iterators on the server.
    await sleep(60);
    return handle;
  };

  const applyServerSnapshotToCache = (
    target: Map<string, BoardElementDto>,
    elements: readonly BoardElementDto[],
  ): void => {
    for (const el of elements) {
      target.set(el.id, el);
    }
  };

  const listAllSyncChanges = async (sinceSeq: number): Promise<SyncChangeEntity[]> =>
    sqlite.repositories.sync.listChangesSince(WORKSPACE_ID, sinceSeq, 200);

  beforeAll(async () => {
    process.env.DB_DRIVER = 'sqlite';
    process.env.LOCAL_SQLITE_PATH = ':memory:';
    process.env.STORAGE_DRIVER = 'memory';
    process.env.CRYPTO_DRIVER = 'noop';
    process.env.PROJECT_URL = process.env.PROJECT_URL || 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      'mock-supabase-service-role-key-for-testing';
    process.env.BETTER_AUTH_SECRET =
      process.env.BETTER_AUTH_SECRET ||
      'mock-better-auth-secret-key-for-testing-only';

    executor = new NodeSqliteExecutor(':memory:');
    sqlite = createSqlitePersistence(executor, {
      clock: clockAdapter,
      ids: idGeneratorAdapter,
    });
    const outbox = new CloudSyncChangeOutboxAdapter({
      syncRepo: sqlite.repositories.sync,
      ids: idGeneratorAdapter,
      clock: clockAdapter,
      logger: createTestLoggerPort('TestCloudSyncOutbox'),
      onChangeAppended: (change) =>
        pubSub.publish('syncChangesAvailable', {
          syncChangesAvailable: change,
        }),
    });

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(Prisma8Service)
      .useValue({
        onModuleInit: jest.fn(async () => undefined),
        onModuleDestroy: jest.fn(async () => undefined),
      })
      .overrideProvider(CORE_PERSISTENCE_HANDLE)
      .useValue({
        repositories: sqlite.repositories,
        unitOfWork: sqlite.unitOfWork,
        pluginStorage: sqlite.pluginStorage,
        outbox,
        init: async () => {
          await sqlite.runMigrations();
        },
        close: async () => {
          await executor.close();
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.use((req: SessionAugmentedRequest, _res: Response, next: NextFunction) => {
      const testUserId = req.headers['x-test-user-id'];
      if (typeof testUserId === 'string') {
        const sess = SESSIONS.get(testUserId);
        if (sess) {
          req.user = sess.user;
          req.session = sess;
        }
      }
      next();
    });
    await app.init();
    await app.listen(0, '127.0.0.1');

    const addr = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsUrl = `ws://127.0.0.1:${addr.port}/graphql`;

    // Seed two users, shared workspace, project, and engine v2 team board.
    await sqlite.seedWorkspace({
      workspaceId: WORKSPACE_ID,
      projectId: PROJECT_ID,
      userId: WS_USER_A.id,
      role: 'owner',
      userEmail: WS_USER_A.email,
      userName: WS_USER_A.name,
      workspaceName: 'Collab Workspace',
      projectName: 'Collab Project',
    });
    await sqlite.seedWorkspace({
      workspaceId: WORKSPACE_ID,
      projectId: PROJECT_ID,
      userId: WS_USER_B.id,
      role: 'member',
      userEmail: WS_USER_B.email,
      userName: WS_USER_B.name,
      workspaceName: 'Collab Workspace',
      projectName: 'Collab Project',
    });
    await sqlite.repositories.thoughtsBoards.create({
      id: BOARD_ID,
      projectId: PROJECT_ID,
      type: BoardType.TEAM,
      engineVersion: 2,
      seq: 0,
    });

    expect(baseUrl).toContain('http://127.0.0.1:');
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('Scenario 1: streams sustained 30Hz presence + interleaved applyBoardOps with 0 429s, 0 drops, 0 self-echoes, and p95 < 100ms', async () => {
    const opSentAtMs = new Map<string, number>();
    const presenceSentAtMs = new Map<string, number>();
    const clientA = await connectWsClient(
      WS_USER_A.id,
      CLIENT_A_ID,
      opSentAtMs,
      presenceSentAtMs,
    );
    const clientB = await connectWsClient(
      WS_USER_B.id,
      CLIENT_B_ID,
      opSentAtMs,
      presenceSentAtMs,
    );

    try {
      const throttledErrors: string[] = [];
      const droppedOps: string[] = [];
      const expectedOpCountPerClient = 6;

      const streamClient = async (
        userId: string,
        clientId: string,
        prefix: string,
        ownHandle: SubscribedWsClient,
      ): Promise<void> => {
        for (let i = 1; i <= 60; i += 1) {
          const cursorX = i * 10 + (clientId === CLIENT_A_ID ? 1 : 2);
          const cursorY = i * 5 + (clientId === CLIENT_A_ID ? 1 : 2);
          presenceSentAtMs.set(`${clientId}:${cursorX}:${cursorY}`, Date.now());
          const pRes = await graphqlPost<{
            updateBoardPresence: BoardPresenceEventDto;
          }>(userId, UPDATE_PRESENCE_MUTATION, {
            input: {
              boardId: BOARD_ID,
              clientId,
              cursorX,
              cursorY,
              selectedIds: [],
            },
          });
          if (isThrottled(pRes.status, pRes.body)) {
            throttledErrors.push(`presence:${clientId}:${i}`);
          } else if (pRes.body.errors?.length) {
            throw new Error(
              `Presence error (${clientId}:${i}): ${JSON.stringify(pRes.body.errors)}`,
            );
          }

          if (i % 10 === 0) {
            const step = i / 10;
            const id = `${prefix}-${step}`;
            const version = 1;
            const versionNonce = step * 10 + (clientId === CLIENT_A_ID ? 1 : 2);
            opSentAtMs.set(`${id}:${version}:${versionNonce}`, Date.now());
            const opRes = await graphqlPost<{
              applyBoardOps: {
                seq: number;
                accepted: BoardElementDto[];
                rejected: BoardElementDto[];
              };
            }>(userId, APPLY_BOARD_OPS_MUTATION, {
              boardId: BOARD_ID,
              clientId,
              ops: [
                {
                  id,
                  type: 'rect',
                  parentId: null,
                  index: `a${prefix}${step}`,
                  data: { x: cursorX, y: cursorY, width: 120, height: 80 },
                  version,
                  versionNonce,
                  isDeleted: false,
                },
              ],
            });
            if (isThrottled(opRes.status, opRes.body)) {
              throttledErrors.push(`ops:${clientId}:${step}`);
            } else if (
              opRes.body.errors?.length ||
              (opRes.body.data?.applyBoardOps.accepted.length ?? 0) !== 1
            ) {
              droppedOps.push(`${id}:${JSON.stringify(opRes.body)}`);
            } else if (opRes.body.data?.applyBoardOps.accepted) {
              applyServerSnapshotToCache(
                ownHandle.elementCache,
                opRes.body.data.applyBoardOps.accepted,
              );
            }
          }

          // ~30Hz pacing
          await sleep(10);
        }
      };

      await Promise.all([
        streamClient(WS_USER_A.id, CLIENT_A_ID, 's1a', clientA),
        streamClient(WS_USER_B.id, CLIENT_B_ID, 's1b', clientB),
      ]);

      await waitForCondition(
        () =>
          clientA.remoteOps.length >= expectedOpCountPerClient &&
          clientB.remoteOps.length >= expectedOpCountPerClient &&
          clientA.remotePresence.length >= 60 &&
          clientB.remotePresence.length >= 60,
        5000,
        'all presence and op broadcasts delivered',
      );

      // Verify per-user throttle isolation on the default-limit (100/min) query
      // when two distinct authenticated users share loopback IP 127.0.0.1.
      for (let i = 0; i < 55; i += 1) {
        const [rA, rB] = await Promise.all([
          graphqlPost<{ boardElements: BoardElementDto[] }>(
            WS_USER_A.id,
            BOARD_ELEMENTS_QUERY,
            { boardId: BOARD_ID },
          ),
          graphqlPost<{ boardElements: BoardElementDto[] }>(
            WS_USER_B.id,
            BOARD_ELEMENTS_QUERY,
            { boardId: BOARD_ID },
          ),
        ]);
        if (isThrottled(rA.status, rA.body)) {
          throttledErrors.push(`query:A:${i}`);
        }
        if (isThrottled(rB.status, rB.body)) {
          throttledErrors.push(`query:B:${i}`);
        }
      }

      const serverQuery = await graphqlPost<{
        boardElements: BoardElementDto[];
      }>(WS_USER_A.id, BOARD_ELEMENTS_QUERY, { boardId: BOARD_ID });
      const serverElements = serverQuery.body.data?.boardElements ?? [];

      const opLatenciesAll = [
        ...clientA.opLatenciesMs,
        ...clientB.opLatenciesMs,
      ];
      const presenceLatenciesAll = [
        ...clientA.presenceLatenciesMs,
        ...clientB.presenceLatenciesMs,
      ];
      const opsP95 = percentile(opLatenciesAll, 95);
      const presenceP95 = percentile(presenceLatenciesAll, 95);

      console.info(
        `[board-collab-ws] Scenario 1 latency summary: ops p50=${percentile(opLatenciesAll, 50)}ms p95=${opsP95}ms max=${Math.max(0, ...opLatenciesAll)}ms | presence p50=${percentile(presenceLatenciesAll, 50)}ms p95=${presenceP95}ms max=${Math.max(0, ...presenceLatenciesAll)}ms`,
      );

      expect(throttledErrors).toEqual([]);
      expect(droppedOps).toEqual([]);
      // Server echoes include sender clientId; clients must filter all self-echoes.
      expect(
        clientA.remoteOps.every((ev) => ev.clientId === CLIENT_B_ID),
      ).toBe(true);
      expect(
        clientB.remoteOps.every((ev) => ev.clientId === CLIENT_A_ID),
      ).toBe(true);
      expect(
        clientA.remotePresence.every((ev) => ev.clientId === CLIENT_B_ID),
      ).toBe(true);
      expect(
        clientB.remotePresence.every((ev) => ev.clientId === CLIENT_A_ID),
      ).toBe(true);
      expect(clientA.selfEchoCount).toBeGreaterThan(0);
      expect(clientB.selfEchoCount).toBeGreaterThan(0);

      expect(opsP95).toBeLessThan(100);
      expect(presenceP95).toBeLessThan(100);

      expect(canonicalElementSnapshot(Array.from(clientA.elementCache.values()))).toEqual(
        canonicalElementSnapshot(serverElements),
      );
      expect(canonicalElementSnapshot(Array.from(clientB.elementCache.values()))).toEqual(
        canonicalElementSnapshot(serverElements),
      );
    } finally {
      await clientA.dispose();
      await clientB.dispose();
    }
  }, 30_000);

  it('Scenario 2: merges concurrent same-element field-clock edits (geom + text/style) into v = max + 1 and persists both', async () => {
    const opSentAtMs = new Map<string, number>();
    const presenceSentAtMs = new Map<string, number>();
    const clientA = await connectWsClient(
      WS_USER_A.id,
      CLIENT_A_ID,
      opSentAtMs,
      presenceSentAtMs,
    );
    const clientB = await connectWsClient(
      WS_USER_B.id,
      CLIENT_B_ID,
      opSentAtMs,
      presenceSentAtMs,
    );

    try {
      const elementId = 's2-merge-card';
      const seedRes = await graphqlPost<{
        applyBoardOps: { accepted: BoardElementDto[] };
      }>(WS_USER_A.id, APPLY_BOARD_OPS_MUTATION, {
        boardId: BOARD_ID,
        clientId: CLIENT_A_ID,
        ops: [
          {
            id: elementId,
            type: 'card',
            parentId: null,
            index: 'b0',
            data: {
              x: 0,
              y: 0,
              width: 200,
              height: 120,
              title: 'Initial',
              style: { fill: '#111111' },
              _fieldClocks: { geom: 1000, text: 1000, style: 1000 },
            },
            version: 1,
            versionNonce: 10,
            isDeleted: false,
          },
        ],
      });
      expect(seedRes.body.data?.applyBoardOps.accepted).toHaveLength(1);

      const [resA, resB] = await Promise.all([
        graphqlPost<{ applyBoardOps: { accepted: BoardElementDto[] } }>(
          WS_USER_A.id,
          APPLY_BOARD_OPS_MUTATION,
          {
            boardId: BOARD_ID,
            clientId: CLIENT_A_ID,
            ops: [
              {
                id: elementId,
                type: 'card',
                parentId: null,
                index: 'b0',
                data: {
                  x: 240,
                  y: 120,
                  width: 200,
                  height: 120,
                  title: 'Initial',
                  style: { fill: '#111111' },
                  _fieldClocks: { geom: 2000, text: 1000, style: 1000 },
                },
                version: 2,
                versionNonce: 100,
                isDeleted: false,
              },
            ],
          },
        ),
        graphqlPost<{ applyBoardOps: { accepted: BoardElementDto[] } }>(
          WS_USER_B.id,
          APPLY_BOARD_OPS_MUTATION,
          {
            boardId: BOARD_ID,
            clientId: CLIENT_B_ID,
            ops: [
              {
                id: elementId,
                type: 'card',
                parentId: null,
                index: 'b0',
                data: {
                  x: 0,
                  y: 0,
                  width: 200,
                  height: 120,
                  title: 'Merged Title',
                  style: { fill: '#0ea5e9' },
                  _fieldClocks: { geom: 1000, text: 3000, style: 3000 },
                },
                version: 2,
                versionNonce: 200,
                isDeleted: false,
              },
            ],
          },
        ),
      ]);

      const acceptedAll = [
        ...(resA.body.data?.applyBoardOps.accepted ?? []),
        ...(resB.body.data?.applyBoardOps.accepted ?? []),
      ];
      const merged = acceptedAll.find((el) => el.id === elementId && el.version === 3);
      expect(merged).toBeDefined();
      expect(merged?.data).toMatchObject({
        x: 240,
        y: 120,
        title: 'Merged Title',
        style: { fill: '#0ea5e9' },
      });

      await waitForCondition(
        () =>
          clientA.remoteOps.some((ev) =>
            ev.elements.some((el) => el.id === elementId && el.version === 3),
          ) ||
          clientB.remoteOps.some((ev) =>
            ev.elements.some((el) => el.id === elementId && el.version === 3),
          ),
        3000,
        'merged v3 element broadcast to WS subscriber',
      );

      // Wait for BoardRoomManager debounce flush (250ms) and assert persisted DB row.
      await sleep(400);
      const dbRows = await sqlite.repositories.boardElements.listByBoard(BOARD_ID);
      const persisted = dbRows.find((row) => row.id === elementId);
      expect(persisted?.version).toBe(3);
      expect(persisted?.data).toMatchObject({
        x: 240,
        y: 120,
        title: 'Merged Title',
        style: { fill: '#0ea5e9' },
      });
    } finally {
      await clientA.dispose();
      await clientB.dispose();
    }
  }, 30_000);

  it('Scenario 3: isolates hot WS applyBoardOps from sync writes (batched on flush) and merges/preserves state under concurrent sync.push', async () => {
    // 3a: Hot applyBoardOps must NOT synchronously write 1 SyncChange per op prior to room flush.
    const stormElId = 's3-storm-rect';
    await graphqlPost(WS_USER_B.id, APPLY_BOARD_OPS_MUTATION, {
      boardId: BOARD_ID,
      clientId: CLIENT_B_ID,
      ops: [
        {
          id: stormElId,
          type: 'rect',
          parentId: null,
          index: 'c0',
          data: { x: 1, y: 1, _fieldClocks: { geom: 1000 } },
          version: 1,
          versionNonce: 1,
          isDeleted: false,
        },
      ],
    });
    // Wait for initial create flush and settle any SyncChange bookkeeping.
    await sleep(400);
    const seqBeforeStorm = await sqlite.repositories.sync.getLatestSeq(WORKSPACE_ID);

    for (let v = 2; v <= 6; v += 1) {
      await graphqlPost(WS_USER_B.id, APPLY_BOARD_OPS_MUTATION, {
        boardId: BOARD_ID,
        clientId: CLIENT_B_ID,
        ops: [
          {
            id: stormElId,
            type: 'rect',
            parentId: null,
            index: 'c0',
            data: { x: v * 10, y: v * 10, _fieldClocks: { geom: 1000 + v * 100 } },
            version: v,
            versionNonce: v,
            isDeleted: false,
          },
        ],
      });
    }

    const immediateChanges = await listAllSyncChanges(seqBeforeStorm);
    expect(immediateChanges).toHaveLength(0);

    // Wait for BoardRoomManager flush and assert 1 batched SyncChange record (not 5).
    await sleep(400);
    const flushedChanges = await listAllSyncChanges(seqBeforeStorm);
    expect(flushedChanges).toHaveLength(1);
    expect(flushedChanges[0]?.entityType).toBe('boardElement');
    expect(flushedChanges[0]?.entityId).toBe(BOARD_ID);

    // 3b: sync.push with concurrent _fieldClocks must merge instead of clobbering/rejecting.
    const mergeElId = 's3-sync-merge-card';
    await graphqlPost(WS_USER_A.id, APPLY_BOARD_OPS_MUTATION, {
      boardId: BOARD_ID,
      clientId: CLIENT_A_ID,
      ops: [
        {
          id: mergeElId,
          type: 'card',
          parentId: null,
          index: 'c1',
          data: {
            x: 200,
            y: 150,
            title: 'Server Text',
            style: { fill: '#111111' },
            _fieldClocks: { geom: 2000, text: 1000, style: 1000 },
          },
          version: 2,
          versionNonce: 50,
          isDeleted: false,
        },
      ],
    });
    await sleep(400);

    const pushMergeRes = await graphqlPost<{
      pushSyncMutations: {
        results: Array<{ status: string; resolution: string }>;
      };
    }>(WS_USER_B.id, PUSH_SYNC_MUTATIONS, {
      input: {
        workspaceId: WORKSPACE_ID,
        deviceId: CLIENT_B_ID,
        mutations: [
          {
            mutationId: `mut-merge-${randomUUID()}`,
            entityType: 'boardElement',
            entityId: mergeElId,
            operation: 'upsert',
            payload: {
              id: mergeElId,
              thoughtsBoardId: BOARD_ID,
              type: 'card',
              parentId: null,
              index: 'c1',
              data: {
                x: 10,
                y: 10,
                title: 'Desktop Text',
                style: { fill: '#10b981' },
                _fieldClocks: { geom: 1000, text: 3000, style: 3000 },
              },
              version: 2,
              versionNonce: 999,
              isDeleted: false,
            },
          },
        ],
      },
    });
    expect(pushMergeRes.body.errors).toBeUndefined();
    const afterMergeRows = await sqlite.repositories.boardElements.listByBoard(BOARD_ID);
    const mergedRow = afterMergeRows.find((r) => r.id === mergeElId);
    expect(mergedRow?.version).toBe(3);
    expect(mergedRow?.data).toMatchObject({
      x: 200,
      y: 150,
      title: 'Desktop Text',
      style: { fill: '#10b981' },
    });

    // 3c: Stale sync.push must NEVER regress newer unflushed BoardRoomManager state.
    const guardElId = 's3-room-guard';
    await graphqlPost(WS_USER_B.id, APPLY_BOARD_OPS_MUTATION, {
      boardId: BOARD_ID,
      clientId: CLIENT_B_ID,
      ops: [
        {
          id: guardElId,
          type: 'rect',
          parentId: null,
          index: 'c2',
          data: { x: 100, y: 100 },
          version: 1,
          versionNonce: 1,
          isDeleted: false,
        },
      ],
    });
    await sleep(400);

    await Promise.all([
      graphqlPost(WS_USER_B.id, APPLY_BOARD_OPS_MUTATION, {
        boardId: BOARD_ID,
        clientId: CLIENT_B_ID,
        ops: [
          {
            id: guardElId,
            type: 'rect',
            parentId: null,
            index: 'c2',
            data: { x: 500, y: 500 },
            version: 5,
            versionNonce: 5,
            isDeleted: false,
          },
        ],
      }),
      graphqlPost(WS_USER_B.id, PUSH_SYNC_MUTATIONS, {
        input: {
          workspaceId: WORKSPACE_ID,
          deviceId: CLIENT_B_ID,
          mutations: [
            {
              mutationId: `mut-stale-${randomUUID()}`,
              entityType: 'boardElement',
              entityId: guardElId,
              operation: 'upsert',
              payload: {
                id: guardElId,
                thoughtsBoardId: BOARD_ID,
                type: 'rect',
                parentId: null,
                index: 'c2',
                data: { x: 10, y: 10 },
                version: 3,
                versionNonce: 3,
                isDeleted: false,
              },
            },
          ],
        },
      }),
    ]);

    await sleep(400);
    const afterGuardQuery = await graphqlPost<{
      boardElements: BoardElementDto[];
    }>(WS_USER_A.id, BOARD_ELEMENTS_QUERY, { boardId: BOARD_ID });
    const guardEl = afterGuardQuery.body.data?.boardElements.find(
      (el) => el.id === guardElId,
    );
    expect(guardEl?.version).toBe(5);
    expect(guardEl?.data).toMatchObject({ x: 500, y: 500 });
  }, 30_000);

  it('Scenario 4: converges 100% via boardElements(boardId, sinceSeq) after Client B disconnect/reconnect', async () => {
    const opSentAtMs = new Map<string, number>();
    const presenceSentAtMs = new Map<string, number>();
    const clientB = await connectWsClient(
      WS_USER_B.id,
      CLIENT_B_ID,
      opSentAtMs,
      presenceSentAtMs,
    );

    const initialRes = await graphqlPost<{ boardElements: BoardElementDto[] }>(
      WS_USER_B.id,
      BOARD_ELEMENTS_QUERY,
      { boardId: BOARD_ID },
    );
    expect(initialRes.body.errors).toBeUndefined();
    const initialElements = initialRes.body.data?.boardElements ?? [];
    applyServerSnapshotToCache(clientB.elementCache, initialElements);
    const lastSeenSeq = initialElements.reduce(
      (max, el) => Math.max(max, el.seq),
      0,
    );

    // Disconnect Client B completely.
    await clientB.dispose();

    // Perform 10 creates/moves/deletes from Client A while Client B is offline.
    const opsSequence = [
      { id: 's4-1', x: 10, version: 1, isDeleted: false },
      { id: 's4-2', x: 20, version: 1, isDeleted: false },
      { id: 's4-3', x: 30, version: 1, isDeleted: false },
      { id: 's4-4', x: 40, version: 1, isDeleted: false },
      { id: 's4-5', x: 50, version: 1, isDeleted: false },
      { id: 's4-1', x: 110, version: 2, isDeleted: false },
      { id: 's4-2', x: 220, version: 2, isDeleted: false },
      { id: 's4-3', x: 330, version: 2, isDeleted: false },
      { id: 's4-4', x: 40, version: 2, isDeleted: true },
      { id: 's4-5', x: 50, version: 2, isDeleted: true },
    ];
    for (let i = 0; i < opsSequence.length; i += 1) {
      const step = opsSequence[i]!;
      const res = await graphqlPost<{
        applyBoardOps: { accepted: BoardElementDto[] };
      }>(WS_USER_A.id, APPLY_BOARD_OPS_MUTATION, {
        boardId: BOARD_ID,
        clientId: CLIENT_A_ID,
        ops: [
          {
            id: step.id,
            type: 'rect',
            parentId: null,
            index: `d${step.id}`,
            data: { x: step.x, y: i * 10 },
            version: step.version,
            versionNonce: 100 + i,
            isDeleted: step.isDeleted,
          },
        ],
      });
      expect(res.body.data?.applyBoardOps.accepted).toHaveLength(1);
    }

    // Reconnect Client B with a fresh WS token and catch up with sinceSeq.
    const reconnectedB = await connectWsClient(
      WS_USER_B.id,
      CLIENT_B_ID,
      opSentAtMs,
      presenceSentAtMs,
    );
    try {
      applyServerSnapshotToCache(reconnectedB.elementCache, initialElements);
      const deltaRes = await graphqlPost<{ boardElements: BoardElementDto[] }>(
        WS_USER_B.id,
        BOARD_ELEMENTS_QUERY,
        { boardId: BOARD_ID, sinceSeq: lastSeenSeq },
      );
      expect(deltaRes.body.errors).toBeUndefined();
      const delta = deltaRes.body.data?.boardElements ?? [];
      expect(delta.length).toBeGreaterThanOrEqual(5);
      for (const el of delta) {
        if (el.isDeleted) {
          reconnectedB.elementCache.delete(el.id);
        } else {
          reconnectedB.elementCache.set(el.id, el);
        }
      }

      const fullServerRes = await graphqlPost<{
        boardElements: BoardElementDto[];
      }>(WS_USER_A.id, BOARD_ELEMENTS_QUERY, { boardId: BOARD_ID });
      expect(fullServerRes.body.errors).toBeUndefined();
      const fullServer = fullServerRes.body.data?.boardElements ?? [];

      expect(
        canonicalElementSnapshot(Array.from(reconnectedB.elementCache.values())),
      ).toEqual(canonicalElementSnapshot(fullServer));
    } finally {
      await reconnectedB.dispose();
    }
  }, 30_000);

  it('Scenario 5: suppresses server-side self-echoes per clientId on same userId, runs warm ops/presence with 0 DB queries, and stays non-blocking during slow DB flush', async () => {
    const device1Id = 'dev-same-user-1';
    const device2Id = 'dev-same-user-2';
    const token1 = await mintWsToken(WS_USER_A.id);
    const token2 = await mintWsToken(WS_USER_A.id);
    const client1 = createClient({
      url: wsUrl,
      webSocketImpl: WebSocket,
      connectionParams: { token: token1 },
    });
    const client2 = createClient({
      url: wsUrl,
      webSocketImpl: WebSocket,
      connectionParams: { token: token2 },
    });

    const dev1Ops: BoardOpsEventDto[] = [];
    const dev2Ops: BoardOpsEventDto[] = [];
    const dev1Presence: BoardPresenceEventDto[] = [];
    const dev2Presence: BoardPresenceEventDto[] = [];

    const subQueryOps = `
      subscription OnBoardOps($boardId: ID!, $clientId: String) {
        boardOps(boardId: $boardId, clientId: $clientId) {
          boardId
          seq
          actorId
          clientId
          elements { ${BOARD_ELEMENT_FIELDS} }
        }
      }
    `;
    const subQueryPresence = `
      subscription OnBoardPresence($boardId: ID!, $clientId: String) {
        boardPresence(boardId: $boardId, clientId: $clientId) {
          boardId
          userId
          clientId
          presenceSeq
          name
          color
          cursor { x y }
          selectedIds
          updatedAt
        }
      }
    `;

    const subscribeAll = (
      client: Client,
      clientId: string,
      opsTarget: BoardOpsEventDto[],
      presenceTarget: BoardPresenceEventDto[],
    ): (() => void)[] => {
      const unsub1 = client.subscribe<{ boardOps: BoardOpsEventDto }>(
        { query: subQueryOps, variables: { boardId: BOARD_ID, clientId } },
        {
          next: (msg) => {
            if (msg.data?.boardOps) opsTarget.push(msg.data.boardOps);
          },
          error: () => undefined,
          complete: () => undefined,
        },
      );
      const unsub2 = client.subscribe<{ boardPresence: BoardPresenceEventDto }>(
        { query: subQueryPresence, variables: { boardId: BOARD_ID, clientId } },
        {
          next: (msg) => {
            if (msg.data?.boardPresence) presenceTarget.push(msg.data.boardPresence);
          },
          error: () => undefined,
          complete: () => undefined,
        },
      );
      return [unsub1, unsub2];
    };

    const unsubs = [
      ...subscribeAll(client1, device1Id, dev1Ops, dev1Presence),
      ...subscribeAll(client2, device2Id, dev2Ops, dev2Presence),
    ];

    try {
      await sleep(150);

      // Warm room + permission cache first.
      const seedRes = await graphqlPost<{ applyBoardOps: { accepted: BoardElementDto[] } }>(
        WS_USER_A.id,
        APPLY_BOARD_OPS_MUTATION,
        {
          boardId: BOARD_ID,
          clientId: device1Id,
          ops: [
            {
              id: 's5-el',
              type: 'rect',
              parentId: null,
              index: 'z0',
              data: { x: 10, y: 10 },
              version: 1,
              versionNonce: 1,
              isDeleted: false,
            },
          ],
        },
      );
      expect(seedRes.body.data?.applyBoardOps.accepted).toHaveLength(1);
      await waitForCondition(() => dev2Ops.some((e) => e.clientId === device1Id), 2000, 'dev2 receives seed op');
      dev1Ops.length = 0;
      dev2Ops.length = 0;
      dev1Presence.length = 0;
      dev2Presence.length = 0;

      // Count DB reads/writes on hot presence & warm applyBoardOps.
      const findBoardSpy = jest.spyOn(sqlite.repositories.thoughtsBoards, 'findById');
      const listByBoardSpy = jest.spyOn(sqlite.repositories.boardElements, 'listByBoard');
      const updateBoardElSpy = jest.spyOn(sqlite.repositories.boardElements, 'update');

      try {
        await graphqlPost(WS_USER_A.id, UPDATE_PRESENCE_MUTATION, {
          input: {
            boardId: BOARD_ID,
            clientId: device1Id,
            presenceSeq: 1,
            cursorX: 50,
            cursorY: 60,
            selectedIds: [],
          },
        });
        await waitForCondition(
          () => dev2Presence.length >= 1,
          2000,
          'dev2 receives presence from dev1 on same userId',
        );
        expect(dev1Presence).toHaveLength(0);
        expect(dev2Presence[0]?.clientId).toBe(device1Id);

        const origUpdate = sqlite.repositories.boardElements.update.bind(
          sqlite.repositories.boardElements,
        );
        updateBoardElSpy.mockImplementation(async (...args) => {
          await sleep(200);
          return origUpdate(...args);
        });

        await graphqlPost(WS_USER_A.id, APPLY_BOARD_OPS_MUTATION, {
          boardId: BOARD_ID,
          clientId: device1Id,
          ops: [
            {
              id: 's5-el',
              type: 'rect',
              parentId: null,
              index: 'z0',
              data: { x: 40, y: 40 },
              version: 2,
              versionNonce: 2,
              isDeleted: false,
            },
          ],
        });

        const startOpMs = Date.now();
        await graphqlPost(WS_USER_A.id, APPLY_BOARD_OPS_MUTATION, {
          boardId: BOARD_ID,
          clientId: device1Id,
          ops: [
            {
              id: 's5-el',
              type: 'rect',
              parentId: null,
              index: 'z0',
              data: { x: 80, y: 80 },
              version: 3,
              versionNonce: 3,
              isDeleted: false,
            },
          ],
        });
        const warmOpMs = Date.now() - startOpMs;
        expect(warmOpMs).toBeLessThan(80);
        expect(findBoardSpy).toHaveBeenCalledTimes(0);
        expect(listByBoardSpy).toHaveBeenCalledTimes(0);

        await waitForCondition(
          () => dev2Ops.some((e) => e.elements.some((el) => el.version === 3)),
          2000,
          'dev2 receives v3 op',
        );
        expect(dev1Ops).toHaveLength(0);
      } finally {
        findBoardSpy.mockRestore();
        listByBoardSpy.mockRestore();
        updateBoardElSpy.mockRestore();
      }
    } finally {
      for (const unsub of unsubs) unsub();
      await client1.dispose();
      await client2.dispose();
    }
  }, 30_000);
});
