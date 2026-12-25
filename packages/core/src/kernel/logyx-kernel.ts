import type { ActorContext } from '../auth/actor-context.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../errors/domain-errors.js';
import { createGuardedAdapters, ensureCapability } from './capability-guard.js';
import type {
  CommandDefinition,
  HookEvent,
  HookHandler,
  HookPattern,
  HookPhase,
  LogyxKernelAdapters,
  LogyxPlugin,
  PluginInfo,
  PluginSetupContext,
  QueryDefinition,
  SyncRecordExtraction,
} from './types.js';

interface RegisteredPluginState {
  plugin: LogyxPlugin;
  enabled: boolean;
  initialized: boolean;
  commands: Set<string>;
  queries: Set<string>;
  hookDisposers: Array<() => void>;
}

interface StoredCommand {
  pluginId: string;
  definition: CommandDefinition<unknown, unknown>;
}

interface StoredQuery {
  pluginId: string;
  definition: QueryDefinition<unknown, unknown>;
}

interface HookEntry {
  id: string;
  pluginId: string | null;
  handler: HookHandler;
}

function parseInput<T>(schema: CommandDefinition<T, unknown>['inputSchema'], input: unknown, opName: string): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(`Invalid input for '${opName}'`, {
      issues: result.error.issues,
    });
  }
  return result.data;
}

function registerHookEntry(
  hooks: Map<HookPattern, HookEntry[]>,
  id: string,
  pattern: HookPattern,
  handler: HookHandler,
  pluginId: string | null,
): () => void {
  const entry: HookEntry = { id, pluginId, handler };
  const list = hooks.get(pattern) ?? [];
  list.push(entry);
  hooks.set(pattern, list);

  return () => {
    const current = hooks.get(pattern);
    if (!current) {
      return;
    }
    const idx = current.findIndex((item) => item.id === entry.id);
    if (idx >= 0) {
      current.splice(idx, 1);
    }
  };
}

async function runHooks(
  hooks: Map<HookPattern, HookEntry[]>,
  plugins: Map<string, RegisteredPluginState>,
  phase: HookPhase,
  event: HookEvent,
  logger: LogyxKernelAdapters['logger'],
): Promise<void> {
  const exactKey = `${phase}:${event.name}` as HookPattern;
  const wildcardKey = `${phase}:*` as HookPattern;
  const handlers = [
    ...(hooks.get(exactKey) ?? []),
    ...(hooks.get(wildcardKey) ?? []),
  ];

  for (const entry of handlers) {
    if (entry.pluginId !== null && !plugins.get(entry.pluginId)?.enabled) {
      continue;
    }
    if (phase === 'onError') {
      try {
        await entry.handler(event);
      } catch (hookError) {
        logger.error(`Error inside hook '${exactKey}'`, {
          hookPluginId: entry.pluginId,
          error: hookError instanceof Error ? hookError.message : String(hookError),
        });
      }
      continue;
    }
    await entry.handler(event);
  }
}

async function recordOutboxIfDeclared(
  adapters: LogyxKernelAdapters,
  def: CommandDefinition<unknown, unknown>,
  input: unknown,
  output: unknown,
  actor: ActorContext,
): Promise<void> {
  if (!def.syncEntity || !adapters.outbox) {
    return;
  }
  const extracted = def.extractSyncRecord
    ? def.extractSyncRecord(input, output, actor)
    : inferSyncRecord(input, output);
  if (!extracted) {
    return;
  }
  const workspaceId =
    extracted.workspaceId ??
    actor.activeOrganizationId ??
    (actor.mode === 'local' ? 'local' : null);
  if (!workspaceId) {
    return;
  }

  await adapters.outbox.append({
    workspaceId,
    entityType: def.syncEntity,
    entityId: extracted.entityId,
    operation: extracted.operation ?? def.syncOperation ?? 'upsert',
    payload: extracted.payload ?? toPayloadRecord(output),
    actorId: actor.userId,
  });
}

function inferSyncRecord(
  input: unknown,
  output: unknown,
): SyncRecordExtraction | null {
  const outRec = toPayloadRecord(output);
  if (typeof outRec.id === 'string' && outRec.id.length > 0) {
    return { entityId: outRec.id, payload: outRec };
  }
  const inRec = toPayloadRecord(input);
  if (typeof inRec.id === 'string' && inRec.id.length > 0) {
    return { entityId: inRec.id, payload: inRec };
  }
  if (typeof inRec.docId === 'string' && inRec.docId.length > 0) {
    return { entityId: inRec.docId, payload: inRec };
  }
  return null;
}

function toPayloadRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { value };
}

export class LogyxKernel {
  private readonly plugins = new Map<string, RegisteredPluginState>();
  private readonly commands = new Map<string, StoredCommand>();
  private readonly queries = new Map<string, StoredQuery>();
  private readonly hooks = new Map<HookPattern, HookEntry[]>();
  private readonly bootOrder: string[] = [];

  constructor(private readonly adapters: LogyxKernelAdapters) {}

  public registerPlugin(
    plugin: LogyxPlugin,
    options?: { enabled?: boolean },
  ): this {
    if (this.plugins.has(plugin.id)) {
      throw new ConflictError(`Plugin '${plugin.id}' is already registered`);
    }
    this.plugins.set(plugin.id, {
      plugin,
      enabled: options?.enabled ?? true,
      initialized: false,
      commands: new Set(),
      queries: new Set(),
      hookDisposers: [],
    });
    return this;
  }

  public async installPlugin(
    plugin: LogyxPlugin,
    options?: { enabled?: boolean },
  ): Promise<PluginInfo> {
    this.registerPlugin(plugin, options);
    const state = this.plugins.get(plugin.id)!;
    try {
      const ctx = this.buildPluginContext(state);
      await state.plugin.setup(ctx);
      state.initialized = true;
      this.bootOrder.push(state.plugin.id);
      if (state.enabled && state.plugin.onEnable) {
        await state.plugin.onEnable();
      }
      return this.toPluginInfo(state);
    } catch (error) {
      await this.unregisterPlugin(plugin.id);
      throw error;
    }
  }

  public async boot(): Promise<void> {
    for (const state of this.plugins.values()) {
      if (state.initialized) {
        continue;
      }
      const ctx = this.buildPluginContext(state);
      await state.plugin.setup(ctx);
      state.initialized = true;
      this.bootOrder.push(state.plugin.id);
      if (state.enabled && state.plugin.onEnable) {
        await state.plugin.onEnable();
      }
    }
  }

  public async shutdown(): Promise<void> {
    const reverseOrder = [...this.bootOrder].reverse();
    this.bootOrder.length = 0;

    for (const pluginId of reverseOrder) {
      const state = this.plugins.get(pluginId);
      if (!state || !state.initialized) {
        continue;
      }
      if (state.plugin.onShutdown) {
        await state.plugin.onShutdown();
      }
      state.initialized = false;
    }
  }

  public async enablePlugin(pluginId: string): Promise<void> {
    const state = this.plugins.get(pluginId);
    if (!state) {
      throw new NotFoundError(`Plugin '${pluginId}' is not registered`);
    }
    if (state.enabled) {
      return;
    }
    state.enabled = true;
    if (state.initialized && state.plugin.onEnable) {
      await state.plugin.onEnable();
    }
  }

  public async disablePlugin(pluginId: string): Promise<void> {
    const state = this.plugins.get(pluginId);
    if (!state) {
      throw new NotFoundError(`Plugin '${pluginId}' is not registered`);
    }
    if (!state.enabled) {
      return;
    }
    state.enabled = false;
    if (state.initialized && state.plugin.onDisable) {
      await state.plugin.onDisable();
    }
  }

  public async unregisterPlugin(pluginId: string): Promise<void> {
    const state = this.plugins.get(pluginId);
    if (!state) {
      return;
    }
    if (state.initialized && state.plugin.onShutdown) {
      await state.plugin.onShutdown();
    }
    for (const commandName of state.commands) {
      this.commands.delete(commandName);
    }
    for (const queryName of state.queries) {
      this.queries.delete(queryName);
    }
    for (const dispose of state.hookDisposers) {
      dispose();
    }
    const bootIdx = this.bootOrder.indexOf(pluginId);
    if (bootIdx >= 0) {
      this.bootOrder.splice(bootIdx, 1);
    }
    this.plugins.delete(pluginId);
  }

  public listPlugins(): PluginInfo[] {
    return Array.from(this.plugins.values()).map((state) =>
      this.toPluginInfo(state),
    );
  }

  private toPluginInfo(state: RegisteredPluginState): PluginInfo {
    return {
      id: state.plugin.id,
      name: state.plugin.name,
      version: state.plugin.version,
      ...(state.plugin.description !== undefined
        ? { description: state.plugin.description }
        : {}),
      ...(state.plugin.author !== undefined
        ? { author: state.plugin.author }
        : {}),
      source:
        state.plugin.source ??
        (state.plugin.id.startsWith('core.') ? 'core' : 'local'),
      enabled: state.enabled,
      permissions: [...state.plugin.permissions],
      commands: Array.from(state.commands),
      queries: Array.from(state.queries),
    };
  }

  public registerHook(pattern: HookPattern, handler: HookHandler): () => void {
    return registerHookEntry(
      this.hooks,
      this.adapters.ids.cuid(),
      pattern,
      handler,
      null,
    );
  }

  public async executeCommand<TOut = unknown>(
    name: string,
    rawInput: unknown,
    actor: ActorContext | null,
  ): Promise<TOut> {
    const stored = this.commands.get(name);
    if (!stored) {
      throw new NotFoundError(`Command '${name}' is not registered`);
    }
    const owner = this.plugins.get(stored.pluginId);
    if (!owner?.enabled) {
      throw new ForbiddenError(`Plugin '${stored.pluginId}' is disabled`);
    }
    if (!actor) {
      throw new UnauthorizedError(`Authentication required for command '${name}'`);
    }

    const parsed = parseInput(stored.definition.inputSchema, rawInput, name);
    try {
      await runHooks(this.hooks, this.plugins, 'before', { phase: 'before', kind: 'command', name, input: parsed, actor }, this.adapters.logger);
      const output = await stored.definition.handler(parsed, actor);
      await recordOutboxIfDeclared(this.adapters, stored.definition, parsed, output, actor);
      await runHooks(this.hooks, this.plugins, 'after', { phase: 'after', kind: 'command', name, input: parsed, actor, output }, this.adapters.logger);
      return output as TOut;
    } catch (error) {
      await runHooks(this.hooks, this.plugins, 'onError', { phase: 'onError', kind: 'command', name, input: parsed, actor, error }, this.adapters.logger);
      throw error;
    }
  }

  public async executeQuery<TOut = unknown>(
    name: string,
    rawInput: unknown,
    actor: ActorContext | null,
  ): Promise<TOut> {
    const stored = this.queries.get(name);
    if (!stored) {
      throw new NotFoundError(`Query '${name}' is not registered`);
    }
    const owner = this.plugins.get(stored.pluginId);
    if (!owner?.enabled) {
      throw new ForbiddenError(`Plugin '${stored.pluginId}' is disabled`);
    }
    if (!stored.definition.allowAnonymous && !actor) {
      throw new UnauthorizedError(`Authentication required for query '${name}'`);
    }

    const parsed = parseInput(stored.definition.inputSchema, rawInput, name);
    try {
      await runHooks(this.hooks, this.plugins, 'before', { phase: 'before', kind: 'query', name, input: parsed, actor }, this.adapters.logger);
      const output = await stored.definition.handler(parsed, actor);
      await runHooks(this.hooks, this.plugins, 'after', { phase: 'after', kind: 'query', name, input: parsed, actor, output }, this.adapters.logger);
      return output as TOut;
    } catch (error) {
      await runHooks(this.hooks, this.plugins, 'onError', { phase: 'onError', kind: 'query', name, input: parsed, actor, error }, this.adapters.logger);
      throw error;
    }
  }

  private buildPluginContext(state: RegisteredPluginState): PluginSetupContext {
    const pluginId = state.plugin.id;
    const permissions = state.plugin.permissions;
    const guardedAdapters = createGuardedAdapters(pluginId, permissions, this.adapters);

    return {
      pluginId,
      adapters: guardedAdapters,
      config: this.adapters.config ?? {},
      registerCommand: <TIn, TOut>(definition: CommandDefinition<TIn, TOut>): void => {
        if (this.commands.has(definition.name)) {
          throw new ConflictError(`Command '${definition.name}' is already registered`);
        }
        state.commands.add(definition.name);
        this.commands.set(definition.name, {
          pluginId,
          definition: definition as CommandDefinition<unknown, unknown>,
        });
      },
      registerQuery: <TIn, TOut>(definition: QueryDefinition<TIn, TOut>): void => {
        if (this.queries.has(definition.name)) {
          throw new ConflictError(`Query '${definition.name}' is already registered`);
        }
        state.queries.add(definition.name);
        this.queries.set(definition.name, {
          pluginId,
          definition: definition as QueryDefinition<unknown, unknown>,
        });
      },
      registerHook: (pattern: HookPattern, handler: HookHandler): (() => void) => {
        ensureCapability(pluginId, permissions, 'hooks');
        const dispose = registerHookEntry(
          this.hooks,
          this.adapters.ids.cuid(),
          pattern,
          handler,
          pluginId,
        );
        state.hookDisposers.push(dispose);
        return dispose;
      },
      executeCommand: <TOut = unknown>(name: string, input: unknown, actor: ActorContext): Promise<TOut> => {
        ensureCapability(pluginId, permissions, 'commands:invoke');
        return this.executeCommand<TOut>(name, input, actor);
      },
      executeQuery: <TOut = unknown>(name: string, input: unknown, actor: ActorContext | null): Promise<TOut> => {
        ensureCapability(pluginId, permissions, 'queries:invoke');
        return this.executeQuery<TOut>(name, input, actor);
      },
    };
  }
}
