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
  moveDocumentTool,
  searchDocumentsTool,
  getDocumentBacklinksTool,
  getDocumentOutgoingLinksTool,
} from './tools/documents.js';
import { listWorkspacesTool } from './tools/workspaces.js';
import {
  listProjectsTool,
  createProjectTool,
  renameProjectTool,
  deleteProjectTool,
} from './tools/projects.js';
import {
  listFoldersTool,
  createFolderTool,
  renameFolderTool,
  deleteFolderTool,
  moveFolderTool,
} from './tools/folders.js';
import {
  listTicketsTool,
  getTicketTool,
  createTicketTool,
  updateTicketTool,
  moveTicketTool,
  deleteTicketTool,
  addTicketCommentTool,
  deleteTicketCommentTool,
} from './tools/kanban.js';
import { listBookmarksTool, toggleBookmarkTool } from './tools/bookmarks.js';
import {
  listNotificationsTool,
  markNotificationReadTool,
  markAllNotificationsReadTool,
} from './tools/notifications.js';
import { getCurrentUserTool, listWorkspaceMembersTool } from './tools/users.js';
import {
  listTrashTool,
  restoreDocumentTool,
  restoreFolderTool,
  restoreProjectTool,
  emptyTrashTool,
} from './tools/trash.js';
import {
  getThoughtsBoardTool,
  getPersonalBoardTool,
  updateBoardStringsTool,
  upsertBoardElementsTool,
  toggleBubbleCollapseTool,
} from './tools/thoughts-board.js';
import {
  createFokeraTool,
  updateFokeraContentTool,
  renameFokeraTool,
  deleteFokeraTool,
} from './tools/fokera.js';
import { searchWorkspaceTool } from './tools/search.js';
import { schemaResources } from './resources/schemas.js';
import { buildWorkspaceContext } from './lib/resolver.js';
import dotenv from 'dotenv';
import { z } from 'zod';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import {
  verifyBearerToken,
  VerifiedToken,
  type RequestContext,
} from './lib/auth.js';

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
// MCP Server & Tool Registration
// ---------------------------------------------------------------------------

interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodRawShape;
  handler: (
    args: never,
    extra: RequestContext & { verifiedToken?: VerifiedToken },
  ) => Promise<unknown>;
}

/**
 * Middleware-like wrapper to inject authentication context into tool handlers.
 * Ensures the auth header is persisted for downstream API calls.
 */
function withAuth(
  tool: Tool,
  sessionAuth?: { token: VerifiedToken; header: string },
): Tool {
  return {
    ...tool,
    handler: async (args, extra) => {
      const timestamp = new Date().toISOString();
      console.error(`[${timestamp}] [MCP] Tool called: ${tool.name}`);

      // Use pre-verified token from session if available
      if (sessionAuth) {
        return tool.handler(
          args,
          Object.assign({}, extra, {
            verifiedToken: sessionAuth.token,
            authHeader: sessionAuth.header,
          }),
        );
      }

      // Fallback: Extract Authorization header from MCP request metadata
      const authHeader =
        extra?._meta?.headers?.authorization ||
        extra?._meta?.headers?.Authorization;

      try {
        const verifiedToken = await verifyBearerToken(
          authHeader as string | undefined,
        );
        return tool.handler(
          args,
          Object.assign({}, extra, {
            verifiedToken,
            authHeader: authHeader as string,
          }),
        );
      } catch (error: unknown) {
        console.error(
          `[${new Date().toISOString()}] [MCP] Authentication failed for tool ${tool.name}:`,
          error,
        );
        throw error;
      }
    },
  };
}

/**
 * Creates and configures a new McpServer instance with all tools and resources.
 */
function createMcpServer(sessionAuth?: {
  token: VerifiedToken;
  header: string;
}): McpServer {
  console.error(
    `[${new Date().toISOString()}] [MCP] Creating McpServer instance...`,
  );
  const server = new McpServer({
    name: 'LogyxCode MCP Server',
    version: '1.0.0',
  });

  // Register Tools
  const tools: Tool[] = [
    // Core
    graphqlQueryTool,
    healthTool,
    // Documents
    createDocumentTool,
    getDocumentTool,
    updateDocumentTool,
    deleteDocumentTool,
    listDocumentsTool,
    moveDocumentTool,
    searchDocumentsTool,
    getDocumentBacklinksTool,
    getDocumentOutgoingLinksTool,
    // Workspaces
    listWorkspacesTool,
    // Projects
    listProjectsTool,
    createProjectTool,
    renameProjectTool,
    deleteProjectTool,
    // Folders
    listFoldersTool,
    createFolderTool,
    renameFolderTool,
    deleteFolderTool,
    moveFolderTool,
    // Kanban
    listTicketsTool,
    getTicketTool,
    createTicketTool,
    updateTicketTool,
    moveTicketTool,
    deleteTicketTool,
    addTicketCommentTool,
    deleteTicketCommentTool,
    // Bookmarks
    listBookmarksTool,
    toggleBookmarkTool,
    // Notifications
    listNotificationsTool,
    markNotificationReadTool,
    markAllNotificationsReadTool,
    // Users
    getCurrentUserTool,
    listWorkspaceMembersTool,
    // Trash
    listTrashTool,
    restoreDocumentTool,
    restoreFolderTool,
    restoreProjectTool,
    emptyTrashTool,
    // ThoughtsBoard
    getThoughtsBoardTool,
    getPersonalBoardTool,
    updateBoardStringsTool,
    upsertBoardElementsTool,
    toggleBubbleCollapseTool,
    // Fokera
    createFokeraTool,
    updateFokeraContentTool,
    renameFokeraTool,
    deleteFokeraTool,
    // Search (collapses tree traversal into 1 call)
    searchWorkspaceTool,
  ] as unknown as Tool[];

  for (const tool of tools) {
    const wrappedTool =
      tool.name === 'check_health' ? tool : withAuth(tool, sessionAuth);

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

  // Register dynamic context resource — provides active workspace, recent items, and bookmarks
  if (sessionAuth) {
    server.registerResource(
      'Workspace Context',
      'logyxcode://context',
      {
        mimeType: 'application/json',
        description:
          'Active workspace, recent documents/tickets, and bookmarked items for the current user. ' +
          'Read this resource FIRST to get UUIDs for common resources without tree traversal.',
      },
      async () => {
        const ctx = await buildWorkspaceContext(sessionAuth.token.userId, {
          authHeader: sessionAuth.header,
        });
        return {
          contents: [
            {
              uri: 'logyxcode://context',
              mimeType: 'application/json',
              text: JSON.stringify(ctx, null, 2),
            },
          ],
        };
      },
    );
  }

  return server;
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
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10), // Limit each IP to 100 requests per windowMs
    message:
      'Too many requests from this IP, please try again after 15 minutes',
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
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
    { transport: StreamableHTTPServerTransport; server: McpServer }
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
          // Clean up old session if it exists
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

      let sessionAuth: { token: VerifiedToken; header: string } | undefined;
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
