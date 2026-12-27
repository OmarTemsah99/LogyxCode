import {
  Global,
  Inject,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import {
  LogyxKernel,
  createApiKeysPlugin,
  createBoardElementsPlugin,
  createBookmarksPlugin,
  createDocumentsPlugin,
  createFokeraPlugin,
  createFoldersPlugin,
  createKanbanPlugin,
  createNotificationsPlugin,
  createOrganizationsPlugin,
  createProjectsPlugin,
  createRepositoryNotificationDispatch,
  createSearchPlugin,
  createSyncPlugin,
  createThoughtBubblePlugin,
  createThoughtsBoardPlugin,
  createUploadsPlugin,
  createUsersPlugin,
  type BlobStoragePort,
  type ClockPort,
  type CoreRepositories,
  type CryptoPort,
  type DocumentFormatPort,
  type EventBusPort,
  type IdGeneratorPort,
  type LoggerPort,
  type MailPort,
  type OutboxPort,
  type PluginStoragePort,
  type UnitOfWork,
} from '@logyx/core';
import {
  createPrismaPostgresPersistence,
  type Prisma8ClientLike,
} from '@logyx/adapter-prisma-postgres';
import { MongoClient, createMongoPersistence } from '@logyx/adapter-mongodb';
import { Mysql2Executor, createMysqlPersistence } from '@logyx/adapter-mysql';
import { createSqlitePersistence } from '@logyx/adapter-sqlite';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import { MemoryBlobAdapter } from '@logyx/adapters-infra/blobs/memory';
import { SupabaseBlobAdapter } from '@logyx/adapters-infra/blobs/supabase';
import { AesGcmTenantCryptoAdapter } from '@logyx/adapters-infra/crypto/aes-gcm';
import { NoopCryptoAdapter } from '@logyx/adapters-infra/crypto/noop';
import { BlockNoteFormatAdapter } from '@logyx/adapters-infra/doc-format/blocknote';
import { PlainMarkdownFormatAdapter } from '@logyx/adapters-infra/doc-format/plain-markdown';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { ResendMailAdapter } from '@logyx/adapters-infra/mail/resend';
import { Prisma8Module } from '../prisma8.module.js';
import { Prisma8Service } from '../prisma8.service.js';
import { pubSub, sharedEventBus } from '../pubsub.js';
import { CloudSyncChangeOutboxAdapter } from './cloud-sync-outbox.adapter.js';
import { loadCoreConfig, type CoreConfig } from './core.config.js';
import { loadExternalPluginsFromDir } from './dynamic-plugin-loader.js';
import {
  BLOB_STORAGE_PORT,
  CORE_CONFIG,
  CORE_PERSISTENCE_HANDLE,
  CORE_REPOSITORIES,
  CRYPTO_PORT,
  DOC_FORMAT_PORT,
  EVENT_BUS_PORT,
  LOGYX_KERNEL,
  MAIL_PORT,
  OUTBOX_PORT,
  PLUGIN_STORAGE_PORT,
  UNIT_OF_WORK,
} from './core.tokens.js';
import { LocalBlobTransportController } from './local-blob-transport.controller.js';
import { PluginGatewayResolver } from './plugin-gateway.resolver.js';
import { CoreTenantKeyStore } from './tenant-key-store.adapter.js';

interface PersistenceHandle {
  readonly repositories: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly pluginStorage: PluginStoragePort;
  readonly outbox: OutboxPort;
  init(): Promise<void>;
  close(): Promise<void>;
}

const clockAdapter: ClockPort = { now: () => new Date() };
const idGeneratorAdapter: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => randomUUID(),
};

function createNestLoggerPort(context: string): LoggerPort {
  const logger = new Logger(context);
  return {
    debug: (message, meta) => logger.debug(formatMeta(message, meta)),
    info: (message, meta) => logger.log(formatMeta(message, meta)),
    warn: (message, meta) => logger.warn(formatMeta(message, meta)),
    error: (message, meta) => logger.error(formatMeta(message, meta)),
  };
}

function formatMeta(message: string, meta?: Record<string, unknown>): string {
  if (!meta || Object.keys(meta).length === 0) {
    return message;
  }
  return `${message} ${JSON.stringify(meta)}`;
}

function parseCsv(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function ensureSqliteParentDir(dbPath: string): void {
  if (
    dbPath === ':memory:' ||
    dbPath.startsWith('file::memory:') ||
    dbPath.includes('mode=memory')
  ) {
    return;
  }
  mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
}

function createSqliteHandle(config: CoreConfig): PersistenceHandle {
  ensureSqliteParentDir(config.localSqlitePath);
  const executor = new NodeSqliteExecutor(config.localSqlitePath);
  const sqlite = createSqlitePersistence(executor, {
    clock: clockAdapter,
    ids: idGeneratorAdapter,
  });
  return {
    repositories: sqlite.repositories,
    unitOfWork: sqlite.unitOfWork,
    pluginStorage: sqlite.pluginStorage,
    outbox: sqlite.outbox,
    init: async () => {
      await sqlite.runMigrations();
    },
    close: async () => {
      await executor.close();
    },
  };
}

function createMysqlHandle(config: CoreConfig): PersistenceHandle {
  if (!config.mysqlUrl) {
    throw new Error(
      'Missing MySQL connection string: MYSQL_URL must be set when DB_DRIVER=mysql',
    );
  }
  const executor = new Mysql2Executor(config.mysqlUrl);
  const mysql = createMysqlPersistence(executor, {
    clock: clockAdapter,
    ids: idGeneratorAdapter,
  });
  return {
    repositories: mysql.repositories,
    unitOfWork: mysql.unitOfWork,
    pluginStorage: mysql.pluginStorage,
    outbox: mysql.outbox,
    init: async () => {
      await mysql.runMigrations();
    },
    close: async () => {
      await executor.close();
    },
  };
}

function createMongoHandle(config: CoreConfig): PersistenceHandle {
  if (!config.mongodbUrl) {
    throw new Error(
      'Missing MongoDB connection string: MONGODB_URL must be set when DB_DRIVER=mongodb',
    );
  }
  const client = new MongoClient(config.mongodbUrl);
  const mongo = createMongoPersistence(client, config.mongodbDbName, {
    clock: clockAdapter,
    ids: idGeneratorAdapter,
  });
  return {
    repositories: mongo.repositories,
    unitOfWork: mongo.unitOfWork,
    pluginStorage: mongo.pluginStorage,
    outbox: mongo.outbox,
    init: async () => {
      await client.connect();
      await mongo.ensureIndexes();
    },
    close: async () => {
      await client.close();
    },
  };
}

function createPostgresHandle(prisma8: Prisma8Service): PersistenceHandle {
  // Structural bridge: Prisma8 generated client matches Prisma8ClientLike at runtime.
  const postgres = createPrismaPostgresPersistence(
    prisma8.client as unknown as Prisma8ClientLike,
  );
  return {
    repositories: postgres.repositories,
    unitOfWork: postgres.unitOfWork,
    pluginStorage: postgres.pluginStorage,
    outbox: new CloudSyncChangeOutboxAdapter({
      syncRepo: postgres.repositories.sync,
      ids: idGeneratorAdapter,
      clock: clockAdapter,
      logger: createNestLoggerPort('CloudSyncOutbox'),
      onChangeAppended: (change) =>
        pubSub.publish('syncChangesAvailable', {
          syncChangesAvailable: change,
        }),
    }),
    init: async () => undefined,
    close: async () => undefined,
  };
}

function createPersistenceHandle(
  config: CoreConfig,
  prisma8: Prisma8Service,
): PersistenceHandle {
  switch (config.dbDriver) {
    case 'sqlite':
      return createSqliteHandle(config);
    case 'mysql':
      return createMysqlHandle(config);
    case 'mongodb':
      return createMongoHandle(config);
    case 'prisma-postgres':
      return createPostgresHandle(prisma8);
  }
}

export function createBlobStorageAdapter(config: CoreConfig): BlobStoragePort {
  if (config.storageDriver === 'local-fs') {
    return new LocalFsBlobAdapter({
      rootDir: config.localStorageDir,
      baseUrl: config.localBlobBaseUrl,
      signingSecret: config.localStorageSecret,
      clock: clockAdapter,
    });
  }
  if (config.storageDriver === 'memory') {
    return new MemoryBlobAdapter();
  }
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error(
      'Missing Supabase credentials: PROJECT_URL and SUPABASE_SERVICE_ROLE_KEY must be set',
    );
  }
  return new SupabaseBlobAdapter({
    url: config.supabaseUrl,
    serviceRoleKey: config.supabaseServiceRoleKey,
  });
}

function createMailAdapter(config: CoreConfig, logger: LoggerPort): MailPort {
  if (config.mailDriver === 'resend' && config.resendApiKey) {
    return new ResendMailAdapter({
      apiKey: config.resendApiKey,
      from: config.mailFrom,
      logLinks: !config.isProduction,
      logger,
    });
  }
  return new NoopConsoleMailAdapter({ logger });
}

function createDocFormatAdapter(config: CoreConfig): DocumentFormatPort {
  if (config.docFormatDriver === 'plain-markdown') {
    return new PlainMarkdownFormatAdapter();
  }
  return new BlockNoteFormatAdapter();
}

function createCryptoAdapter(
  config: CoreConfig,
  repos: CoreRepositories,
): CryptoPort {
  if (config.cryptoDriver === 'noop') {
    return new NoopCryptoAdapter();
  }
  return new AesGcmTenantCryptoAdapter({
    keyStore: new CoreTenantKeyStore(repos),
    masterSecret: config.encryptionMasterKey,
    clock: clockAdapter,
  });
}

@Global()
@Module({
  imports: [Prisma8Module],
  controllers: [LocalBlobTransportController],
  providers: [
    PluginGatewayResolver,
    {
      provide: CORE_CONFIG,
      useFactory: (): CoreConfig => loadCoreConfig(),
    },
    {
      provide: CORE_PERSISTENCE_HANDLE,
      inject: [CORE_CONFIG, Prisma8Service],
      useFactory: (
        config: CoreConfig,
        prisma8: Prisma8Service,
      ): PersistenceHandle => createPersistenceHandle(config, prisma8),
    },
    {
      provide: CORE_REPOSITORIES,
      inject: [CORE_PERSISTENCE_HANDLE],
      useFactory: (handle: PersistenceHandle): CoreRepositories =>
        handle.repositories,
    },
    {
      provide: UNIT_OF_WORK,
      inject: [CORE_PERSISTENCE_HANDLE],
      useFactory: (handle: PersistenceHandle): UnitOfWork => handle.unitOfWork,
    },
    {
      provide: PLUGIN_STORAGE_PORT,
      inject: [CORE_PERSISTENCE_HANDLE],
      useFactory: (handle: PersistenceHandle): PluginStoragePort =>
        handle.pluginStorage,
    },
    {
      provide: OUTBOX_PORT,
      inject: [CORE_PERSISTENCE_HANDLE],
      useFactory: (handle: PersistenceHandle): OutboxPort => handle.outbox,
    },
    {
      provide: BLOB_STORAGE_PORT,
      inject: [CORE_CONFIG],
      useFactory: (config: CoreConfig): BlobStoragePort =>
        createBlobStorageAdapter(config),
    },
    {
      provide: MAIL_PORT,
      inject: [CORE_CONFIG],
      useFactory: (config: CoreConfig): MailPort =>
        createMailAdapter(config, createNestLoggerPort('MailAdapter')),
    },
    {
      provide: EVENT_BUS_PORT,
      useValue: sharedEventBus,
    },
    {
      provide: DOC_FORMAT_PORT,
      inject: [CORE_CONFIG],
      useFactory: (config: CoreConfig): DocumentFormatPort =>
        createDocFormatAdapter(config),
    },
    {
      provide: CRYPTO_PORT,
      inject: [CORE_CONFIG, CORE_REPOSITORIES],
      useFactory: (
        config: CoreConfig,
        repos: CoreRepositories,
      ): CryptoPort => createCryptoAdapter(config, repos),
    },
    {
      provide: LOGYX_KERNEL,
      inject: [
        CORE_CONFIG,
        CORE_REPOSITORIES,
        UNIT_OF_WORK,
        BLOB_STORAGE_PORT,
        MAIL_PORT,
        EVENT_BUS_PORT,
        DOC_FORMAT_PORT,
        CRYPTO_PORT,
        PLUGIN_STORAGE_PORT,
        OUTBOX_PORT,
      ],
      useFactory: (
        config: CoreConfig,
        repos: CoreRepositories,
        unitOfWork: UnitOfWork,
        blobs: BlobStoragePort,
        mail: MailPort,
        events: EventBusPort,
        docFormat: DocumentFormatPort,
        crypto: CryptoPort,
        storage: PluginStoragePort,
        outbox: OutboxPort,
      ): LogyxKernel => {
        const notifications = createRepositoryNotificationDispatch({
          repos,
          events,
          ids: idGeneratorAdapter,
          clock: clockAdapter,
        });
        const kernel = new LogyxKernel({
          repos,
          unitOfWork,
          ids: idGeneratorAdapter,
          clock: clockAdapter,
          logger: createNestLoggerPort('LogyxKernel'),
          blobs,
          mail,
          events,
          docFormat,
          crypto,
          storage,
          notifications,
          outbox,
          config: { appUrl: config.appUrl },
        });
        kernel.registerPlugin(createUploadsPlugin());
        kernel.registerPlugin(createBookmarksPlugin());
        kernel.registerPlugin(createDocumentsPlugin());
        kernel.registerPlugin(createUsersPlugin());
        kernel.registerPlugin(createApiKeysPlugin());
        kernel.registerPlugin(
          createOrganizationsPlugin({
            getMasterSecret: () =>
              process.env.ENCRYPTION_MASTER_KEY?.trim() ||
              process.env.BETTER_AUTH_SECRET?.trim() ||
              config.encryptionMasterKey,
            getFounderConfig: () => ({
              userIds: parseCsv(process.env.FOUNDER_USER_IDS),
              userEmails: parseCsv(process.env.FOUNDER_USER_EMAILS),
            }),
          }),
        );
        kernel.registerPlugin(createProjectsPlugin());
        kernel.registerPlugin(createFoldersPlugin());
        kernel.registerPlugin(createThoughtsBoardPlugin());
        kernel.registerPlugin(
          createBoardElementsPlugin({ flushDebounceMs: 250 }),
        );
        kernel.registerPlugin(createFokeraPlugin());
        kernel.registerPlugin(createThoughtBubblePlugin());
        kernel.registerPlugin(createKanbanPlugin());
        kernel.registerPlugin(createNotificationsPlugin());
        kernel.registerPlugin(createSearchPlugin());
        kernel.registerPlugin(createSyncPlugin());
        return kernel;
      },
    },
  ],
  exports: [
    LOGYX_KERNEL,
    CORE_CONFIG,
    BLOB_STORAGE_PORT,
    MAIL_PORT,
    EVENT_BUS_PORT,
    DOC_FORMAT_PORT,
    CRYPTO_PORT,
    PLUGIN_STORAGE_PORT,
    OUTBOX_PORT,
    CORE_REPOSITORIES,
    UNIT_OF_WORK,
  ],
})
export class CoreModule implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(CORE_PERSISTENCE_HANDLE)
    private readonly persistence: PersistenceHandle,
    @Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel,
  ) {}

  public async onModuleInit(): Promise<void> {
    await this.persistence.init();
    await this.kernel.boot();
    await loadExternalPluginsFromDir(
      path.resolve('./.logyx-data/plugins'),
      this.kernel,
      createNestLoggerPort('ExternalPlugins'),
    );
  }

  public async onModuleDestroy(): Promise<void> {
    await this.kernel.shutdown();
    await this.persistence.close();
  }
}
