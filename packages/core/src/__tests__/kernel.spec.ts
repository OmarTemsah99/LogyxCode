import { describe, expect, it, jest } from '@jest/globals';
import { z } from 'zod';
import {
  CapabilityDeniedError,
  ConflictError,
  ForbiddenError,
  LogyxKernel,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type ActorContext,
  type LogyxPlugin,
} from '../index.js';
import { createInMemoryAdapters } from '../testing/in-memory-adapters.js';

const actor: ActorContext = {
  userId: 'user_1',
  activeOrganizationId: 'org_1',
  mode: 'local',
};

describe('LogyxKernel', () => {
  it('boots, enables, disables, unregisters, and shuts down plugins in order', async () => {
    const events: string[] = [];
    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);

    const plugin: LogyxPlugin = {
      id: 'sample.plugin',
      name: 'Sample Plugin',
      version: '1.0.0',
      permissions: [],
      setup(ctx) {
        events.push('setup');
        ctx.registerQuery({
          name: 'sample.ping',
          inputSchema: z.object({}),
          handler: async () => 'pong',
        });
      },
      onEnable() {
        events.push('enable');
      },
      onDisable() {
        events.push('disable');
      },
      onShutdown() {
        events.push('shutdown');
      },
    };

    kernel.registerPlugin(plugin);
    expect(() => kernel.registerPlugin(plugin)).toThrow(ConflictError);

    await kernel.boot();
    expect(events).toEqual(['setup', 'enable']);
    expect(kernel.listPlugins()).toHaveLength(1);
    expect(await kernel.executeQuery('sample.ping', {}, actor)).toBe('pong');

    await kernel.disablePlugin('sample.plugin');
    expect(events).toEqual(['setup', 'enable', 'disable']);
    await expect(kernel.executeQuery('sample.ping', {}, actor)).rejects.toThrow(
      ForbiddenError,
    );

    await kernel.enablePlugin('sample.plugin');
    expect(await kernel.executeQuery('sample.ping', {}, actor)).toBe('pong');

    await kernel.unregisterPlugin('sample.plugin');
    expect(kernel.listPlugins()).toHaveLength(0);
    await expect(kernel.executeQuery('sample.ping', {}, actor)).rejects.toThrow(
      NotFoundError,
    );
    await kernel.shutdown();
    expect(events).toEqual(['setup', 'enable', 'disable', 'enable', 'shutdown']);
  });

  it('denies undeclared capabilities and cross-plugin storage access', async () => {
    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);

    const restrictedPlugin: LogyxPlugin = {
      id: 'restricted.plugin',
      name: 'Restricted',
      version: '1.0.0',
      permissions: ['storage'],
      setup(ctx) {
        expect(() => ctx.adapters.blobs).toThrow(CapabilityDeniedError);
        expect(() => ctx.adapters.repos.documents).toThrow(CapabilityDeniedError);
        expect(() => ctx.registerHook('before:*', () => undefined)).toThrow(
          CapabilityDeniedError,
        );
        expect(() => ctx.executeCommand('other.cmd', {}, actor)).toThrow(
          CapabilityDeniedError,
        );
        ctx.registerCommand({
          name: 'restricted.snooze',
          inputSchema: z.object({}),
          handler: async () => {
            await ctx.adapters.storage.get(
              { workspaceId: 'org_1', pluginId: 'other.plugin', namespace: 'ns' },
              'secret',
            );
          },
        });
      },
    };

    kernel.registerPlugin(restrictedPlugin);
    await kernel.boot();
    await expect(
      kernel.executeCommand('restricted.snooze', {}, actor),
    ).rejects.toThrow(CapabilityDeniedError);
  });

  it('validates input, runs hooks, handles errors, and appends outbox entries', async () => {
    const { adapters, state } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);
    const trace: string[] = [];

    kernel.registerHook('before:items.create', () => {
      trace.push('before:exact');
    });
    kernel.registerHook('before:*', () => {
      trace.push('before:wild');
    });
    kernel.registerHook('after:items.create', () => {
      trace.push('after:exact');
    });
    kernel.registerHook('onError:*', (ev) => {
      trace.push(`error:${ev.name}`);
      throw new Error('hook failure should be swallowed');
    });

    kernel.registerPlugin({
      id: 'items.plugin',
      name: 'Items',
      version: '1.0.0',
      permissions: [],
      setup(ctx) {
        ctx.registerCommand({
          name: 'items.create',
          inputSchema: z.object({ title: z.string().min(1), fail: z.boolean().optional() }),
          syncEntity: 'item',
          syncOperation: 'upsert',
          handler: async (input) => {
            trace.push('handler');
            if (input.fail) {
              throw new Error('boom');
            }
            return { id: 'item_1', title: input.title };
          },
        });
      },
    });

    await kernel.boot();

    await expect(
      kernel.executeCommand('items.create', { title: '' }, actor),
    ).rejects.toThrow(ValidationError);
    await expect(
      kernel.executeCommand('items.create', { title: 'x' }, null),
    ).rejects.toThrow(UnauthorizedError);

    const created = await kernel.executeCommand<{ id: string; title: string }>(
      'items.create',
      { title: 'Hello' },
      actor,
    );
    expect(created).toEqual({ id: 'item_1', title: 'Hello' });
    expect(trace).toEqual(['before:exact', 'before:wild', 'handler', 'after:exact']);
    expect(state.outbox).toHaveLength(1);
    expect(state.outbox[0]?.entityType).toBe('item');
    expect(state.outbox[0]?.entityId).toBe('item_1');

    const errorSpy = jest.spyOn(adapters.logger, 'error');
    await expect(
      kernel.executeCommand('items.create', { title: 'Bad', fail: true }, actor),
    ).rejects.toThrow('boom');
    expect(trace).toContain('error:items.create');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('skips plugin-owned hooks while disabled and keeps global hooks active', async () => {
    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);
    const seen: string[] = [];

    kernel.registerHook('after:work.run', () => {
      seen.push('global:after');
    });

    kernel.registerPlugin({
      id: 'worker.plugin',
      name: 'Worker',
      version: '1.0.0',
      permissions: [],
      setup(ctx) {
        ctx.registerCommand({
          name: 'work.run',
          inputSchema: z.object({ fail: z.boolean().optional() }),
          handler: async (input) => {
            if (input.fail) {
              throw new Error('work failed');
            }
            return 'ok';
          },
        });
      },
    });

    kernel.registerPlugin({
      id: 'observer.plugin',
      name: 'Observer',
      version: '1.0.0',
      permissions: ['hooks'],
      setup(ctx) {
        ctx.registerHook('before:work.run', () => {
          seen.push('observer:before');
        });
        ctx.registerHook('after:work.run', () => {
          seen.push('observer:after');
        });
        ctx.registerHook('onError:work.run', () => {
          seen.push('observer:onError');
        });
      },
    });

    await kernel.boot();

    await kernel.executeCommand('work.run', {}, actor);
    expect(seen).toEqual(['observer:before', 'global:after', 'observer:after']);

    seen.length = 0;
    await kernel.disablePlugin('observer.plugin');
    await kernel.executeCommand('work.run', {}, actor);
    await expect(
      kernel.executeCommand('work.run', { fail: true }, actor),
    ).rejects.toThrow('work failed');
    expect(seen).toEqual(['global:after']);

    seen.length = 0;
    await kernel.enablePlugin('observer.plugin');
    await kernel.executeCommand('work.run', {}, actor);
    expect(seen).toEqual(['observer:before', 'global:after', 'observer:after']);
  });

  it('installs plugins dynamically with metadata and rolls back on setup failure', async () => {
    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);
    await kernel.boot();

    const coreInfo = await kernel.installPlugin({
      id: 'core.sample',
      name: 'Core Sample',
      version: '0.1.0',
      description: 'Built-in test plugin',
      author: 'LogyxCode',
      permissions: [],
      setup(ctx) {
        ctx.registerQuery({
          name: 'coreSample.ping',
          inputSchema: z.object({}),
          handler: async () => 'core-ok',
        });
      },
    });
    expect(coreInfo).toMatchObject({
      id: 'core.sample',
      description: 'Built-in test plugin',
      author: 'LogyxCode',
      source: 'core',
      enabled: true,
    });

    const disabledInfo = await kernel.installPlugin(
      {
        id: 'community.paused',
        name: 'Paused Plugin',
        version: '1.2.3',
        source: 'marketplace',
        permissions: [],
        setup(ctx) {
          ctx.registerQuery({
            name: 'paused.read',
            inputSchema: z.object({}),
            handler: async () => 'secret',
          });
        },
      },
      { enabled: false },
    );
    expect(disabledInfo.enabled).toBe(false);
    expect(disabledInfo.source).toBe('marketplace');
    await expect(kernel.executeQuery('paused.read', {}, actor)).rejects.toThrow(
      ForbiddenError,
    );

    await expect(
      kernel.installPlugin({
        id: 'community.broken',
        name: 'Broken Plugin',
        version: '1.0.0',
        permissions: ['hooks'],
        setup(ctx) {
          ctx.registerCommand({
            name: 'broken.cmd',
            inputSchema: z.object({}),
            handler: async () => 'never',
          });
          ctx.registerHook('before:*', () => undefined);
          throw new Error('setup boom');
        },
      }),
    ).rejects.toThrow('setup boom');

    expect(
      kernel.listPlugins().find((p) => p.id === 'community.broken'),
    ).toBeUndefined();
    await expect(kernel.executeCommand('broken.cmd', {}, actor)).rejects.toThrow(
      NotFoundError,
    );
  });
});
