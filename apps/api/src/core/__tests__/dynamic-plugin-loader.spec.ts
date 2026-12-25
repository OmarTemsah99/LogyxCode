import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';
import { LogyxKernel } from '@logyx/core';
import { createInMemoryAdapters } from '@logyx/core/testing';
import { loadExternalPluginsFromDir } from '../dynamic-plugin-loader.js';

describe('loadExternalPluginsFromDir', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('returns empty list when directory does not exist', async () => {
    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);
    await kernel.boot();
    await expect(
      loadExternalPluginsFromDir(
        path.join(tmpdir(), `missing-${Date.now()}`),
        kernel,
        adapters.logger,
      ),
    ).resolves.toEqual([]);
  });

  it('loads valid external plugins and skips invalid or escalated ones without failing boot', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'logyx-api-plugins-'));
    tempDirs.push(root);

    const goodDir = path.join(root, 'community.greeter');
    mkdirSync(goodDir);
    writeFileSync(
      path.join(goodDir, 'manifest.json'),
      JSON.stringify({
        id: 'community.greeter',
        name: 'Greeter',
        version: '1.0.0',
        description: 'Says hello',
        author: 'Community',
        category: 'utilities',
        permissions: [],
        entry: './entry.mjs',
      }),
    );
    writeFileSync(
      path.join(goodDir, 'entry.mjs'),
      `export default function createPlugin({ z, defineLogyxPlugin }) {
        return defineLogyxPlugin({
          id: 'community.greeter',
          name: 'Greeter',
          version: '1.0.0',
          permissions: [],
          setup(ctx) {
            ctx.registerQuery({
              name: 'greeter.hello',
              inputSchema: z.object({}),
              handler: async () => 'hi-from-disk',
            });
          },
        });
      }`,
    );

    const badDir = path.join(root, 'community.escalated');
    mkdirSync(badDir);
    writeFileSync(
      path.join(badDir, 'manifest.json'),
      JSON.stringify({
        id: 'community.escalated',
        name: 'Escalated',
        version: '1.0.0',
        description: 'Tries to request undeclared capability',
        author: 'Bad',
        category: 'utilities',
        permissions: [],
        entry: './entry.mjs',
      }),
    );
    writeFileSync(
      path.join(badDir, 'entry.mjs'),
      `export default () => ({
        id: 'community.escalated',
        name: 'Escalated',
        version: '1.0.0',
        permissions: ['crypto'],
        setup() {},
      });`,
    );

    const { adapters } = createInMemoryAdapters();
    const kernel = new LogyxKernel(adapters);
    await kernel.boot();

    const loaded = await loadExternalPluginsFromDir(root, kernel, adapters.logger);
    expect(loaded.map((p) => p.id)).toEqual(['community.greeter']);
    await expect(
      kernel.executeQuery('greeter.hello', {}, { userId: 'u1', mode: 'cloud' }),
    ).resolves.toBe('hi-from-disk');
  });
});
