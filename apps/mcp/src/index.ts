import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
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
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'crypto';
import { verifyBearerToken } from './lib/auth.js';

dotenv.config();
// ---------------------------------------------------------------------------
// MCP Server & Tool Registration
// ---------------------------------------------------------------------------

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
 * Verifies JWT access tokens locally via JWKS — no network call per request.
 * Strictly enforces authentication for all tools (except health and login helpers).
 */
function withAuth(tool: Tool, preVerifiedToken?: unknown): Tool {
  return {
    ...tool,
    handler: async (
      args: never,
      extra: { _meta?: { headers?: Record<string, string> } },
    ) => {
      // Use pre-verified token if available (from session establishment)
      if (preVerifiedToken) {
        return tool.handler(
          args,
          Object.assign({}, extra, { verifiedToken: preVerifiedToken }),
        );
      }

      // Fallback: Extract Authorization header from MCP request metadata
      const authHeader =
        extra?._meta?.headers?.authorization ||
        extra?._meta?.headers?.Authorization;

      // This will throw an McpError if the token is missing or invalid.
      const verifiedToken = await verifyBearerToken(
        authHeader as string | undefined,
      );

      // Inject verified token info into the extra context for handlers to use
      return tool.handler(
        args,
        Object.assign({}, extra, { verifiedToken }),
      );
    },
  };
}

/**
 * Creates and configures a new McpServer instance with all tools and resources.
 */
function createMcpServer(preVerifiedToken?: unknown): McpServer {
  const server = new McpServer({
    name: 'LogyxCode MCP Server',
    version: '1.0.0',
  });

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
    const wrappedTool =
      tool.name === 'check_health' ? tool : withAuth(tool, preVerifiedToken);

    server.registerTool(
      wrappedTool.name,
      {
        description: wrappedTool.description,
        inputSchema: wrappedTool.inputSchema,
      },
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

  return server;
}

// ---------------------------------------------------------------------------
// Transport Startup Logic
// ---------------------------------------------------------------------------

if (process.argv.includes('--stdio')) {
  // STDIO MODE: For local CLI usage (Claude Code, etc.)
  const transport = new StdioServerTransport();
  const server = createMcpServer();
  await server.connect(transport);
  console.error('LogyxCode MCP Server running in Stdio mode (Auth Enforced)');
} else {
  // HTTP MODE: For remote usage (Streamable HTTP Transport)
  const app = express();
  app.use(cors());

  const sessions = new Map<
    string,
    { transport: StreamableHTTPServerTransport; server: McpServer }
  >();

  app.post('/mcp', async (req, res) => {
    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      if (sessionId && sessions.has(sessionId)) {
        const { transport } = sessions.get(sessionId)!;
        await transport.handleRequest(req, res);
        return;
      }
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
      });

      // For new sessions, we can attempt to verify the token from the initial headers
      // so the session remains authenticated even if the client doesn't resend it.
      let preVerifiedToken: unknown;
      const authHeader =
        req.headers['authorization'] || req.headers['Authorization'];
      if (authHeader) {
        try {
          preVerifiedToken = await verifyBearerToken(authHeader as string);
        } catch (e) {
          console.error('Initial session auth failed:', e);
          // Don't throw here, let the tools throw if they still lack auth
        }
      }

      const server = createMcpServer(preVerifiedToken);
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid) sessions.delete(sid);
      };
      await server.connect(transport);
      await transport.handleRequest(req, res);
      if (transport.sessionId) {
        sessions.set(transport.sessionId, { transport, server });
      }
    } catch (error) {
      console.error('MCP request error:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal server error' },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && sessions.has(sessionId)) {
      const { transport } = sessions.get(sessionId)!;
      await transport.handleRequest(req, res);
    } else {
      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'No active session' },
        id: null,
      });
    }
  });

  app.delete('/mcp', async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && sessions.has(sessionId)) {
      const { transport } = sessions.get(sessionId)!;
      await transport.handleRequest(req, res);
    } else {
      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'No active session' },
        id: null,
      });
    }
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  const port = parseInt(process.env.MCP_PORT || '3002');
  app.listen(port, () => {
    console.error(`LogyxCode MCP Server running on http://localhost:${port}`);
    console.error(`MCP endpoint: http://localhost:${port}/mcp`);
  });
}
