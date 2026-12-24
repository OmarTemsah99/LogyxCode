import type { LogyxPlugin } from '../../kernel/types.js';
import { registerDocumentCommands } from './documents.commands.js';
import { createDocumentCaches } from './documents.crypto.js';
import { registerDocumentLinkHandlers } from './documents.links.js';
import { registerDocumentQueries } from './documents.queries.js';
import { registerDocumentSyncBlocksCommand } from './documents.sync-blocks.js';

export function createDocumentsPlugin(): LogyxPlugin {
  return {
    id: 'core.documents',
    name: 'Logyx Documents',
    version: '0.1.0',
    permissions: [
      'persistence:documents',
      'persistence:workspace',
      'persistence:uow',
      'docFormat',
      'crypto',
      'events',
      'notifications',
      'commands:invoke',
    ],
    setup(ctx): void {
      const caches = createDocumentCaches();
      registerDocumentCommands(ctx, caches);
      registerDocumentSyncBlocksCommand(ctx, caches);
      registerDocumentQueries(ctx, caches);
      registerDocumentLinkHandlers(ctx, caches);
    },
  };
}
