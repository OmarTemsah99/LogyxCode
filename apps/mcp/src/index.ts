// Redirect all logs to stderr to prevent breaking the MCP stdio protocol
console.log = console.error;

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { graphqlQueryTool } from './tools/graphql.js';
import { healthTool } from './tools/health.js';
import {
  createDocumentTool,
  getDocumentTool,
  updateDocumentTool,
  deleteDocumentTool,
  listDocumentsTool,
} from './tools/documents.js';
import { schemaResources } from './resources/schemas.js';
import dotenv from 'dotenv';
import { z } from 'zod';

import { verifyBearerToken } from './lib/auth.js';

dotenv.config();

const server = new McpServer({
  name: 'LogyxCode MCP Server',
  version: '1.0.0',
});

interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodRawShape;
  handler: (
    args: never,
    extra: { _meta?: { headers?: Record<string, string> } },
  ) => Promise<unknown>;
}

/**
 * Middleware-like wrapper to inject authentication context into tool handlers.
 */
function withAuth(tool: Tool): Tool {
  return {
    ...tool,
    handler: async (
      args: never,
      extra: { _meta?: { headers?: Record<string, string> } },
    ) => {
      // Extract Authorization header from MCP request metadata
      const authHeader =
        extra?._meta?.headers?.authorization ||
        extra?._meta?.headers?.Authorization;

      const session = await verifyBearerToken(authHeader as string | undefined);

      // Inject session into the extra context for handlers to use
      return tool.handler(
        args,
        Object.assign({}, extra, { session }) as {
          _meta?: { headers?: Record<string, string> };
        },
      );
    },
  };
}

// Register Tools
const tools: Tool[] = [
  graphqlQueryTool,
  healthTool,
  createDocumentTool,
  getDocumentTool,
  updateDocumentTool,
  deleteDocumentTool,
  listDocumentsTool,
] as unknown as Tool[];

for (const tool of tools) {
  // Apply auth wrapper to all tools except health checks
  const wrappedTool = tool.name === 'check_health' ? tool : withAuth(tool);

  server.registerTool(
    wrappedTool.name,
    {
      description: wrappedTool.description,
      inputSchema: wrappedTool.inputSchema,
    },
    /**
     * Cast to any to satisfy MCP SDK's complex internal generic types for handlers.
     * The wrapper ensures the handler follows the expected logic.
     */
    wrappedTool.handler as never,
  );
}

// Register Resources
for (const resource of schemaResources) {
  server.registerResource(
    resource.name,
    resource.uri,
    { mimeType: resource.mimeType },
    resource.handler,
  );
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('LogyxCode MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error in MCP server:', error);
  process.exit(1);
});
