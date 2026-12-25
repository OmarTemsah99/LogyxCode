import type { z } from 'zod';
import type { ActorContext } from '../auth/actor-context.js';
import type {
  BlobStoragePort,
  ClockPort,
  CoreRepositories,
  CryptoPort,
  DocumentFormatPort,
  EventBusPort,
  IdGeneratorPort,
  LoggerPort,
  MailPort,
  NotificationDispatchPort,
  OutboxPort,
  PluginStoragePort,
  SearchIndexPort,
  UnitOfWork,
} from '../ports/index.js';

export type PluginCapability =
  | 'persistence:uploads'
  | 'persistence:bookmarks'
  | 'persistence:documents'
  | 'persistence:users'
  | 'persistence:api-keys'
  | 'persistence:organizations'
  | 'persistence:projects'
  | 'persistence:folders'
  | 'persistence:thoughts-boards'
  | 'persistence:board-elements'
  | 'persistence:fokeras'
  | 'persistence:thought-bubbles'
  | 'persistence:kanban'
  | 'persistence:notifications'
  | 'persistence:search'
  | 'persistence:sync'
  | 'persistence:workspace'
  | 'persistence:uow'
  | 'blobs'
  | 'mail'
  | 'events'
  | 'docFormat'
  | 'crypto'
  | 'storage'
  | 'outbox'
  | 'search'
  | 'notifications'
  | 'hooks'
  | 'commands:invoke'
  | 'queries:invoke';

export type HookPhase = 'before' | 'after' | 'onError';

export type HookPattern =
  | `${HookPhase}:${string}`
  | 'before:*'
  | 'after:*'
  | 'onError:*';

export interface HookEvent {
  readonly phase: HookPhase;
  readonly kind: 'command' | 'query';
  readonly name: string;
  readonly input: unknown;
  readonly actor: ActorContext | null;
  readonly output?: unknown;
  readonly error?: unknown;
}

export type HookHandler = (event: HookEvent) => Promise<void> | void;

export interface SyncRecordExtraction {
  entityId: string;
  workspaceId?: string;
  operation?: 'upsert' | 'delete';
  payload?: Record<string, unknown>;
}

export interface CommandDefinition<TIn = unknown, TOut = unknown> {
  readonly name: string;
  readonly inputSchema: z.ZodType<TIn>;
  readonly syncEntity?: string;
  readonly syncOperation?: 'upsert' | 'delete';
  readonly extractSyncRecord?: (
    input: TIn,
    output: TOut,
    actor: ActorContext,
  ) => SyncRecordExtraction | null;
  readonly handler: (input: TIn, actor: ActorContext) => Promise<TOut>;
}

export interface QueryDefinition<TIn = unknown, TOut = unknown> {
  readonly name: string;
  readonly inputSchema: z.ZodType<TIn>;
  readonly allowAnonymous?: boolean;
  readonly handler: (input: TIn, actor: ActorContext | null) => Promise<TOut>;
}

export interface PluginConfig {
  readonly appUrl?: string;
  readonly [key: string]: unknown;
}

export interface LogyxKernelAdapters {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly ids: IdGeneratorPort;
  readonly clock: ClockPort;
  readonly logger: LoggerPort;
  readonly blobs: BlobStoragePort;
  readonly mail: MailPort;
  readonly events: EventBusPort;
  readonly docFormat: DocumentFormatPort;
  readonly crypto: CryptoPort;
  readonly storage: PluginStoragePort;
  readonly notifications: NotificationDispatchPort;
  readonly outbox?: OutboxPort;
  readonly search?: SearchIndexPort;
  readonly config?: PluginConfig;
}

export interface PluginSetupContext {
  readonly pluginId: string;
  readonly adapters: LogyxKernelAdapters;
  readonly config: PluginConfig;
  registerCommand<TIn, TOut>(definition: CommandDefinition<TIn, TOut>): void;
  registerQuery<TIn, TOut>(definition: QueryDefinition<TIn, TOut>): void;
  registerHook(pattern: HookPattern, handler: HookHandler): () => void;
  executeCommand<TOut = unknown>(
    name: string,
    input: unknown,
    actor: ActorContext,
  ): Promise<TOut>;
  executeQuery<TOut = unknown>(
    name: string,
    input: unknown,
    actor: ActorContext | null,
  ): Promise<TOut>;
}

export type PluginSource = 'core' | 'marketplace' | 'local';

export interface LogyxPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly source?: PluginSource;
  readonly permissions: readonly PluginCapability[];
  setup(ctx: PluginSetupContext): Promise<void> | void;
  onEnable?(): Promise<void> | void;
  onDisable?(): Promise<void> | void;
  onShutdown?(): Promise<void> | void;
}

export interface PluginInfo {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly source: PluginSource;
  readonly enabled: boolean;
  readonly permissions: readonly PluginCapability[];
  readonly commands: readonly string[];
  readonly queries: readonly string[];
}
