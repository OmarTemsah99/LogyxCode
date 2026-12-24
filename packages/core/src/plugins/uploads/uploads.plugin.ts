import type { LogyxPlugin } from '../../kernel/types.js';
import { registerUploadCommands } from './uploads.commands.js';
import { registerUploadQueries } from './uploads.queries.js';

export function createUploadsPlugin(): LogyxPlugin {
  return {
    id: 'core.uploads',
    name: 'Logyx Uploads',
    version: '0.1.0',
    permissions: [
      'persistence:uploads',
      'persistence:documents',
      'persistence:workspace',
      'blobs',
    ],
    setup(ctx): void {
      registerUploadCommands(ctx);
      registerUploadQueries(ctx);
    },
  };
}
