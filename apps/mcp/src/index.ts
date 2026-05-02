// Redirect all logs to stderr to prevent breaking the MCP stdio protocol
console.log = console.error;

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { graphqlQueryTool } from './tools/graphql.js';
import { healthTool } from './tools/health.js';
import { schemaResources } from './resources/schemas.js';
import dotenv from 'dotenv';

dotenv.config();

const server = new McpServer({
  name: 'LogyxCode MCP Server',
  version: '1.0.0',
});

// Register Tools using the recommended registerTool method
server.registerTool(
  graphqlQueryTool.name,
  {
    description: graphqlQueryTool.description,
    inputSchema: graphqlQueryTool.inputSchema,
  },
  graphqlQueryTool.handler as any,
);

server.registerTool(
  healthTool.name,
  {
    description: healthTool.description,
    inputSchema: healthTool.inputSchema,
  },
  healthTool.handler as any,
);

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
