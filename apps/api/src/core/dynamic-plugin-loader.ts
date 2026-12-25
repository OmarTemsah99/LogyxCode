import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LoggerPort, LogyxKernel, PluginInfo } from '@logyx/core';
import {
  assertManifestMatchesPlugin,
  createPluginRuntimeSdk,
  parsePluginManifest,
  resolveDynamicPluginExport,
} from '@logyx/plugin-sdk';

const MANIFEST_FILE_NAME = 'manifest.json';

export async function loadExternalPluginsFromDir(
  dirPath: string,
  kernel: LogyxKernel,
  logger: LoggerPort,
): Promise<PluginInfo[]> {
  if (!existsSync(dirPath)) {
    return [];
  }

  const rootReal = realpathSync(dirPath);
  const sdk = createPluginRuntimeSdk();
  const loaded: PluginInfo[] = [];

  for (const dirent of readdirSync(rootReal, { withFileTypes: true })) {
    if (!dirent.isDirectory()) {
      continue;
    }
    const pluginDir = path.join(rootReal, dirent.name);
    const manifestPath = path.join(pluginDir, MANIFEST_FILE_NAME);
    if (!existsSync(manifestPath)) {
      continue;
    }

    try {
      const rawJson = readFileSync(manifestPath, 'utf8');
      const manifest = parsePluginManifest(JSON.parse(rawJson));
      if (manifest.id !== dirent.name) {
        throw new Error(
          `Directory '${dirent.name}' does not match manifest id '${manifest.id}'.`,
        );
      }

      const pluginDirReal = realpathSync(pluginDir);
      const candidateEntry = path.resolve(pluginDirReal, manifest.entry);
      const entryReal = realpathSync(candidateEntry);
      if (
        !entryReal.startsWith(`${pluginDirReal}${path.sep}`) &&
        entryReal !== pluginDirReal
      ) {
        throw new Error(`Entry path escapes plugin directory '${manifest.id}'.`);
      }

      const mod = (await import(pathToFileURL(entryReal).href)) as Record<
        string,
        unknown
      >;
      const plugin = resolveDynamicPluginExport(mod, sdk);
      assertManifestMatchesPlugin(manifest, plugin, manifest.permissions);

      const info = await kernel.installPlugin({
        ...plugin,
        description: plugin.description ?? manifest.description,
        author: plugin.author ?? manifest.author,
        source: plugin.source ?? 'local',
      });
      loaded.push(info);
      logger.info(`Loaded external plugin '${info.id}' v${info.version}`);
    } catch (error) {
      logger.warn(
        `Skipped external plugin directory '${dirent.name}': ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  return loaded;
}
