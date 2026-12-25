import type {
  ActorContext,
  CommandDefinition,
  HookEvent,
  HookPattern,
  LogyxPlugin,
  PluginCapability,
  PluginInfo,
  PluginSetupContext,
  PluginSource,
  QueryDefinition,
} from '@logyx/core';
import { z } from 'zod';
import type { PluginManifest } from './manifest.js';

export type {
  ActorContext,
  CommandDefinition,
  HookEvent,
  HookPattern,
  LogyxPlugin,
  PluginCapability,
  PluginInfo,
  PluginSetupContext,
  PluginSource,
  QueryDefinition,
};

export interface PluginRuntimeSdk {
  readonly z: typeof z;
  readonly defineLogyxPlugin: typeof defineLogyxPlugin;
}

export type DynamicPluginFactory = (sdk: PluginRuntimeSdk) => LogyxPlugin;

export function defineLogyxPlugin(plugin: LogyxPlugin): LogyxPlugin {
  if (!plugin || typeof plugin !== 'object') {
    throw new Error('Plugin definition must be an object.');
  }
  if (typeof plugin.id !== 'string' || plugin.id.trim().length === 0) {
    throw new Error('Plugin definition must include a non-empty id.');
  }
  if (typeof plugin.name !== 'string' || plugin.name.trim().length === 0) {
    throw new Error('Plugin definition must include a non-empty name.');
  }
  if (
    typeof plugin.version !== 'string' ||
    plugin.version.trim().length === 0
  ) {
    throw new Error('Plugin definition must include a non-empty version.');
  }
  if (typeof plugin.setup !== 'function') {
    throw new Error('Plugin definition must implement setup(ctx).');
  }
  if (!Array.isArray(plugin.permissions)) {
    throw new Error('Plugin definition must declare a permissions array.');
  }
  return plugin;
}

export function createPluginRuntimeSdk(): PluginRuntimeSdk {
  return {
    z,
    defineLogyxPlugin,
  };
}

export function resolveDynamicPluginExport(
  moduleExports: Record<string, unknown>,
  sdk: PluginRuntimeSdk = createPluginRuntimeSdk(),
): LogyxPlugin {
  const defaultExport = moduleExports.default;
  if (typeof defaultExport === 'function') {
    return defineLogyxPlugin((defaultExport as DynamicPluginFactory)(sdk));
  }
  const namedFactory = moduleExports.createPlugin;
  if (typeof namedFactory === 'function') {
    return defineLogyxPlugin((namedFactory as DynamicPluginFactory)(sdk));
  }
  if (defaultExport && typeof defaultExport === 'object') {
    return defineLogyxPlugin(defaultExport as LogyxPlugin);
  }
  throw new Error(
    'Plugin entry must export a default plugin/factory or a createPlugin(sdk) function.',
  );
}

export function assertManifestMatchesPlugin(
  manifest: PluginManifest,
  plugin: LogyxPlugin,
  approvedPermissions?: readonly PluginCapability[],
): void {
  if (plugin.id !== manifest.id) {
    throw new Error(
      `Plugin id mismatch: manifest declares '${manifest.id}', entry exported '${plugin.id}'.`,
    );
  }
  if (plugin.version !== manifest.version) {
    throw new Error(
      `Plugin version mismatch for '${manifest.id}': manifest declares '${manifest.version}', entry exported '${plugin.version}'.`,
    );
  }

  const declared = new Set<PluginCapability>(manifest.permissions);
  for (const permission of plugin.permissions) {
    if (!declared.has(permission)) {
      throw new Error(
        `Privilege escalation blocked for '${manifest.id}': entry requests undeclared capability '${permission}'.`,
      );
    }
  }

  if (approvedPermissions) {
    const approved = new Set<PluginCapability>(approvedPermissions);
    for (const permission of manifest.permissions) {
      if (!approved.has(permission)) {
        throw new Error(
          `Permission approval required for '${manifest.id}': capability '${permission}' has not been approved.`,
        );
      }
    }
  }
}
