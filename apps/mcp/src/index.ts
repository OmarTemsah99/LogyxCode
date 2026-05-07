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
import { randomUUID, createHash } from 'crypto';

import { verifyBearerToken } from './lib/auth.js';

dotenv.config();

// ---------------------------------------------------------------------------
// MCP Server & Tool Registration
// ---------------------------------------------------------------------------

const mcpServer = new McpServer({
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
 * Verifies JWT access tokens locally via JWKS — no network call per request.
 * Strictly enforces authentication for all tools (except health and login helpers).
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

      // This will throw an McpError if the token is missing or invalid.
      // This is what will trigger the "Authentication required" message in Claude Code.
      const verifiedToken = await verifyBearerToken(
        authHeader as string | undefined,
      );

      // Inject verified token info into the extra context for handlers to use
      return tool.handler(
        args,
        Object.assign({}, extra, { verifiedToken }) as {
          _meta?: { headers?: Record<string, string> };
        },
      );
    },
  };
}

// Register Login Helper Tool (Public)
mcpServer.registerTool(
  'get_login_url',
  {
    description:
      'Get the URL to authenticate this CLI and obtain an access token.',
    inputSchema: {},
  },
  async () => {
    // 1. Generate a fresh PKCE pair
    const verifier =
      randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    const codeChallenge = createHash('sha256')
      .update(verifier)
      .digest('base64url');

    const state = randomUUID();

    const betterAuthUrl =
      process.env.BETTER_AUTH_URL || 'http://localhost:5000';
    const authUrl = new URL(`${betterAuthUrl}/api/auth/oauth2/authorize`);

    authUrl.searchParams.set('client_id', 'logyxcode-cli');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid mcp:tools offline_access');
    authUrl.searchParams.set('redirect_uri', 'http://localhost:9876/callback');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', state);

    return {
      content: [
        {
          type: 'text',
          text: `To authenticate, please follow these steps:

1. Visit this URL in your browser:
   ${authUrl.toString()}

2. Log in and authorize the CLI.

3. You will be redirected to a page that fails to load (localhost:9876). Copy the 'code' from the URL.

4. Your code_verifier for this session is:
   ${verifier}

5. Use this verifier when exchanging the code for a token.`,
        },
      ],
    };
  },
);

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
  // Apply auth wrapper to all tools except health checks and login helpers
  const wrappedTool =
    tool.name === 'check_health' || tool.name === 'get_login_url'
      ? tool
      : withAuth(tool);

  mcpServer.registerTool(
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
  mcpServer.registerResource(
    resource.name,
    resource.uri,
    { mimeType: resource.mimeType },
    resource.handler,
  );
}

// ---------------------------------------------------------------------------
// Transport Startup Logic
// ---------------------------------------------------------------------------

if (process.argv.includes('--stdio')) {
  // STDIO MODE: For local CLI usage (Claude Code, etc.)
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);
  console.error('LogyxCode MCP Server running in Stdio mode (Auth Enforced)');
} else {
  // HTTP MODE: For remote usage (Streamable HTTP Transport)
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/.well-known/oauth-protected-resource', (_req, res) => {
    const authIssuer =
      process.env.AUTH_ISSUER ||
      process.env.API_URL?.replace('/graphql', '') + '/api/auth' ||
      'http://localhost:5000/api/auth';
    const mcpServerUrl = process.env.MCP_SERVER_URL || 'http://localhost:3002';
    res.json({
      resource: mcpServerUrl,
      authorization_servers: [authIssuer],
      scopes_supported: [
        'openid',
        'profile',
        'email',
        'offline_access',
        'mcp:tools',
      ],
      bearer_methods_supported: ['header'],
    });
  });

  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.post('/mcp', async (req, res) => {
    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      if (sessionId && transports.has(sessionId)) {
        const transport = transports.get(sessionId)!;
        await transport.handleRequest(req, res);
        return;
      }
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
      });
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid) transports.delete(sid);
      };
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res);
      if (transport.sessionId) {
        transports.set(transport.sessionId, transport);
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
    if (sessionId && transports.has(sessionId)) {
      const transport = transports.get(sessionId)!;
      await transport.handleRequest(req, res);
    } else {
      res
        .status(400)
        .json({
          jsonrpc: '2.0',
          error: { code: -32000, message: 'No active session' },
          id: null,
        });
    }
  });

  app.delete('/mcp', async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && transports.has(sessionId)) {
      const transport = transports.get(sessionId)!;
      await transport.handleRequest(req, res);
    } else {
      res
        .status(400)
        .json({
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
