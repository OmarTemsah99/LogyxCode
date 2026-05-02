import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// The MCP server is in apps/mcp/src/resources/
// The API is in apps/api/
const rootDir = join(__dirname, '../../../../');
const apiDir = join(rootDir, 'apps/api');

export const schemaResources = [
  {
    uri: 'file:///prisma/schema',
    name: 'Prisma Schema',
    description: 'The Prisma database schema for LogyxCode.',
    mimeType: 'text/plain',
    handler: async () => {
      try {
        const path = join(apiDir, 'prisma/schema.prisma');
        const content = await readFile(path, 'utf-8');
        return {
          contents: [
            {
              uri: 'file:///prisma/schema',
              mimeType: 'text/plain',
              text: content,
            },
          ],
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          contents: [
            {
              uri: 'file:///prisma/schema',
              mimeType: 'text/plain',
              text: `Error reading Prisma schema: ${message}`,
            },
          ],
        };
      }
    },
  },
  {
    uri: 'file:///graphql/schema',
    name: 'GraphQL Schema',
    description: 'The generated GraphQL schema for the LogyxCode API.',
    mimeType: 'text/plain',
    handler: async () => {
      try {
        const path = join(apiDir, 'src/schema.gql');
        const content = await readFile(path, 'utf-8');
        return {
          contents: [
            {
              uri: 'file:///graphql/schema',
              mimeType: 'text/plain',
              text: content,
            },
          ],
        };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          contents: [
            {
              uri: 'file:///graphql/schema',
              mimeType: 'text/plain',
              text: `Error reading GraphQL schema: ${message}`,
            },
          ],
        };
      }
    },
  },
];
