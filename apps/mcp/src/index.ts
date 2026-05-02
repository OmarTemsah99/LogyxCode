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

import { verifyBearerToken } from './lib/auth.js';

dotenv.config();

const server = new McpServer({
  name: 'LogyxCode MCP Server',
  version: '1.0.0',
});

/**
 * Middleware-like wrapper to inject authentication context into tool handlers.
 */
function withAuth(tool: any) {
  return {
    ...tool,
    handler: async (args: any, extra: any) => {
      // Extract Authorization header from MCP request metadata
      const authHeader =
        extra?._meta?.headers?.authorization ||
        extra?._meta?.headers?.Authorization;

      const session = await verifyBearerToken(authHeader);

      // Inject session into the extra context for handlers to use
      return tool.handler(args, { ...extra, session });
    },
  };
}

// Register Tools
const tools = [
  graphqlQueryTool,
  healthTool,
  createDocumentTool,
  getDocumentTool,
  updateDocumentTool,
  deleteDocumentTool,
  listDocumentsTool,
];

for (const tool of tools) {
  // Apply auth wrapper to all tools except health checks
  const wrappedTool = tool.name === 'check_health' ? tool : withAuth(tool);

  server.registerTool(
    wrappedTool.name,
    {
      description: wrappedTool.description,
      inputSchema: wrappedTool.inputSchema,
    },
    wrappedTool.handler as any,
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
