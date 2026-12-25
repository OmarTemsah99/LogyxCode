import {
  createLogyxMcpServer,
  type McpRequestContext,
  type McpSessionAuth,
} from '@logyx/mcp-tools';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import cors from 'cors';
import { randomUUID } from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { verifyBearerToken, type VerifiedToken } from './lib/auth.js';
import { fetchWithTimeout } from './lib/fetch.js';
import { gqlRequest } from './lib/graphql-client.js';
import { schemaResources } from './resources/schemas.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      verifiedToken?: VerifiedToken;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '../.env') });

// ---------------------------------------------------------------------------
// Global Error Handlers
// ---------------------------------------------------------------------------

process.on('unhandledRejection', (reason, promise) => {
  console.error(
    `[${new Date().toISOString()}] [CRITICAL] Unhandled Rejection at:`,
    promise,
    'reason:',
    reason,
  );
});

process.on('uncaughtException', (error) => {
  console.error(
    `[${new Date().toISOString()}] [CRITICAL] Uncaught Exception:`,
    error,
  );
});

// ---------------------------------------------------------------------------
// Health Probe & Server Factory
// ---------------------------------------------------------------------------

async function checkRemoteServicesHealth(): Promise<string> {
  const services = [
    {
      name: 'API',
      url:
        (process.env.API_URL?.replace('/graphql', '') ||
          'http://localhost:8000') + '/health',
    },
    {
      name: 'Web',
      url: (process.env.WEB_URL || 'http://localhost:3001') + '/health',
    },
  ];

  const results = await Promise.all(
    services.map(async (service) => {
      try {
        const res = await fetchWithTimeout(
          service.url,
          { method: 'GET' },
          5000,
        );
        return `${service.name}: ${res.ok ? 'UP' : 'DOWN'} (${res.status})`;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return `${service.name}: UNREACHABLE (${message})`;
      }
    }),
  );

  return results.join('\n');
}

function createMcpServer(sessionAuth?: McpSessionAuth) {
  console.error(
    `[${new Date().toISOString()}] [MCP] Creating McpServer instance...`,
  );

  return createLogyxMcpServer({
    serverName: 'LogyxCode MCP Server',
    serverVersion: '1.0.0',
    gqlRequest,
    checkHealth: checkRemoteServicesHealth,
    sessionAuth,
    staticResources: schemaResources,
    onToolCall: (toolName) => {
      console.error(`[${new Date().toISOString()}] [MCP] Tool called: ${toolName}`);
    },
    onAuthError: (toolName, error) => {
      console.error(
        `[${new Date().toISOString()}] [MCP] Authentication failed for tool ${toolName}:`,
        error,
      );
    },
    authenticate: async (extra: McpRequestContext) => {
      const authHeader =
        extra?._meta?.headers?.authorization ||
        extra?._meta?.headers?.Authorization;
      const verifiedToken = await verifyBearerToken(authHeader);
      return { token: verifiedToken, header: authHeader };
    },
  });
}

// ---------------------------------------------------------------------------
// Transport Startup Logic
// ---------------------------------------------------------------------------

if (process.argv.includes('--stdio')) {
  console.error(
    `[${new Date().toISOString()}] [TRANSPORT] Starting Stdio transport...`,
  );
  const transport = new StdioServerTransport();
  const server = createMcpServer();
  await server.connect(transport);
  console.error(
    `[${new Date().toISOString()}] [TRANSPORT] LogyxCode MCP Server running in Stdio mode`,
  );
} else {
  // HTTP MODE: For remote usage (Streamable HTTP Transport)
  const app = express();
  app.use(cors());

  // Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    message:
      'Too many requests from this IP, please try again after 15 minutes',
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use(limiter);
  app.use(express.json());

  const authMiddleware: express.RequestHandler = async (req, res, next) => {
    const authHeader =
      req.headers['authorization'] || req.headers['Authorization'];
    try {
      if (!authHeader) {
        res.status(401).json({
          jsonrpc: '2.0',
          error: {
            code: -32099,
            message: 'Unauthorized: Missing Authorization header',
          },
          id: null,
        });
        return;
      }
      const verifiedToken = await verifyBearerToken(authHeader as string);
      req.verifiedToken = verifiedToken;
      next();
    } catch (error: unknown) {
      console.error(
        `[${new Date().toISOString()}] [AUTH] Middleware authentication failed:`,
        error,
      );
      res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32099, message: 'Unauthorized: Invalid token' },
        id: null,
      });
    }
  };

  app.use('/mcp', authMiddleware);

  // Structured HTTP Request Logger
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.error(
        `[${new Date().toISOString()}] [HTTP] ${req.method} ${req.url} ${res.statusCode} (${duration}ms)`,
      );
    });
    next();
  });

  const sessions = new Map<
    string,
    { transport: StreamableHTTPServerTransport; server: ReturnType<typeof createMcpServer> }
  >();

  app.post('/mcp', async (req, res) => {
    const timestamp = new Date().toISOString();
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    const method = req.body?.method;
    const isInitialize = method === 'initialize';

    console.error(
      `[${timestamp}] [MCP] POST /mcp - Session: ${sessionId || 'NEW'} - Method: ${method || 'UNKNOWN'}`,
    );

    try {
      if (sessionId) {
        if (sessions.has(sessionId) && !isInitialize) {
          const { transport } = sessions.get(sessionId)!;
          console.error(
            `[${timestamp}] [TRANSPORT] Reusing session ${sessionId}.`,
          );
          await transport.handleRequest(req, res, req.body);
          return;
        } else if (isInitialize) {
          console.error(
            `[${timestamp}] [MCP] Initialize with existing session ID ${sessionId}. Creating fresh session.`,
          );
          if (sessions.has(sessionId)) {
            const old = sessions.get(sessionId)!;
            await old.transport.close?.();
            sessions.delete(sessionId);
          }
        } else {
          console.error(
            `[${timestamp}] [MCP] Stale session: ${sessionId}. Returning 404.`,
          );
          res.status(404).json({
            jsonrpc: '2.0',
            error: { code: -32000, message: 'Session unknown or expired' },
            id: null,
          });
          return;
        }
      }

      console.error(`[${timestamp}] [TRANSPORT] Creating new transport...`);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => {
          const id = randomUUID();
          console.error(
            `[${new Date().toISOString()}] [TRANSPORT] Generated Session ID: ${id}`,
          );
          return id;
        },
        enableJsonResponse: true,
      });

      transport.onerror = (error) => {
        console.error(
          `[${new Date().toISOString()}] [TRANSPORT] Error for session ${transport.sessionId}:`,
          error,
        );
      };

      transport.onclose = () => {
        const sid = transport.sessionId;
        console.error(
          `[${new Date().toISOString()}] [TRANSPORT] Session closed: ${sid}`,
        );
        if (sid) sessions.delete(sid);
      };

      let sessionAuth: McpSessionAuth | undefined;
      const authHeader =
        req.headers['authorization'] || req.headers['Authorization'];
      const verifiedToken = req.verifiedToken;

      if (verifiedToken && authHeader) {
        sessionAuth = { token: verifiedToken, header: authHeader as string };
        console.error(
          `[${new Date().toISOString()}] [AUTH] Authenticated user: ${verifiedToken.userId}`,
        );
      }

      const server = createMcpServer(sessionAuth);
      console.error(
        `[${new Date().toISOString()}] [MCP] Connecting server to transport...`,
      );
      await server.connect(transport);
      console.error(
        `[${new Date().toISOString()}] [MCP] Server connected. Handling request...`,
      );

      await transport.handleRequest(req, res, req.body);
      console.error(
        `[${new Date().toISOString()}] [MCP] Request handled. Session: ${transport.sessionId}`,
      );

      if (transport.sessionId) {
        sessions.set(transport.sessionId, { transport, server });
        console.error(
          `[${new Date().toISOString()}] [TRANSPORT] Session ${transport.sessionId} persisted.`,
        );
      }
    } catch (error: unknown) {
      console.error(
        `[${new Date().toISOString()}] [MCP] POST /mcp Error:`,
        error,
      );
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
    console.error(
      `[${new Date().toISOString()}] [MCP] GET /mcp - Session: ${sessionId}`,
    );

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
    console.error(
      `[${new Date().toISOString()}] [MCP] DELETE /mcp - Session: ${sessionId}`,
    );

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

  const port = parseInt(process.env.PORT || process.env.MCP_PORT || '3002', 10);
  app.listen(port, () => {
    console.error(
      `[${new Date().toISOString()}] [SERVER] LogyxCode MCP Server running on http://localhost:${port}`,
    );
    console.error(
      `[${new Date().toISOString()}] [SERVER] MCP endpoint: http://localhost:${port}/mcp`,
    );
  });
}
