import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createResourceResolvers } from './resolver.js';
import { createBookmarkTools } from './tools/bookmarks.js';
import { createDocumentTools } from './tools/documents.js';
import { createFokeraTools } from './tools/fokera.js';
import { createFolderTools } from './tools/folders.js';
import { createGraphqlTools } from './tools/graphql.js';
import { createHealthTool } from './tools/health.js';
import { createKanbanTools } from './tools/kanban.js';
import { createNotificationTools } from './tools/notifications.js';
import { createProjectTools } from './tools/projects.js';
import { createSearchTools } from './tools/search.js';
import { createThoughtsBoardTools } from './tools/thoughts-board.js';
import { createTrashTools } from './tools/trash.js';
import { createUserTools } from './tools/users.js';
import { createWorkspaceTools } from './tools/workspaces.js';
import type {
  GraphQLExecuteFn,
  LogyxMcpTool,
  McpRequestContext,
  McpStaticResource,
  McpToolDeps,
  VerifiedMcpToken,
} from './types.js';

export interface CreateLogyxMcpToolsOptions {
  readonly gqlRequest: GraphQLExecuteFn;
  readonly checkHealth?: () => Promise<string>;
}

export interface McpSessionAuth {
  readonly token: VerifiedMcpToken;
  readonly header: string;
}

export interface CreateLogyxMcpServerOptions {
  readonly serverName?: string;
  readonly serverVersion?: string;
  readonly gqlRequest: GraphQLExecuteFn;
  readonly checkHealth?: () => Promise<string>;
  readonly sessionAuth?: McpSessionAuth;
  readonly authenticate?: (
    extra: McpRequestContext,
  ) => Promise<{ token: VerifiedMcpToken; header?: string }>;
  readonly staticResources?: readonly McpStaticResource[];
  readonly enableContextResource?: boolean;
  readonly onToolCall?: (toolName: string) => void;
  readonly onAuthError?: (toolName: string, error: unknown) => void;
}

export function createLogyxMcpTools(
  options: CreateLogyxMcpToolsOptions,
): { deps: McpToolDeps; tools: LogyxMcpTool[] } {
  const resolvers = createResourceResolvers(options.gqlRequest);
  const deps: McpToolDeps = {
    gqlRequest: options.gqlRequest,
    resolvers,
  };

  const tools: LogyxMcpTool[] = [
    ...createGraphqlTools(deps),
    createHealthTool(options.checkHealth),
    ...createDocumentTools(deps),
    ...createWorkspaceTools(deps),
    ...createProjectTools(deps),
    ...createFolderTools(deps),
    ...createKanbanTools(deps),
    ...createBookmarkTools(deps),
    ...createNotificationTools(deps),
    ...createUserTools(deps),
    ...createTrashTools(deps),
    ...createThoughtsBoardTools(deps),
    ...createFokeraTools(deps),
    ...createSearchTools(deps),
  ];

  return { deps, tools };
}

function wrapToolWithAuth(
  tool: LogyxMcpTool,
  options: CreateLogyxMcpServerOptions,
): LogyxMcpTool {
  return {
    ...tool,
    handler: async (args, extra) => {
      options.onToolCall?.(tool.name);

      if (options.sessionAuth) {
        return tool.handler(args, {
          ...extra,
          verifiedToken: options.sessionAuth.token,
          authHeader: options.sessionAuth.header,
        });
      }

      if (!options.authenticate) {
        throw new Error(
          `Authentication required for tool "${tool.name}" but no authenticator or sessionAuth was configured.`,
        );
      }

      try {
        const verified = await options.authenticate(extra);
        const header =
          verified.header ??
          extra?.authHeader ??
          extra?._meta?.headers?.authorization ??
          extra?._meta?.headers?.Authorization;
        return tool.handler(args, {
          ...extra,
          verifiedToken: verified.token,
          authHeader: header,
        });
      } catch (error: unknown) {
        options.onAuthError?.(tool.name, error);
        throw error;
      }
    },
  };
}

export function createLogyxMcpServer(
  options: CreateLogyxMcpServerOptions,
): McpServer {
  const server = new McpServer({
    name: options.serverName ?? 'LogyxCode MCP Server',
    version: options.serverVersion ?? '1.0.0',
  });

  const { deps, tools } = createLogyxMcpTools({
    gqlRequest: options.gqlRequest,
    checkHealth: options.checkHealth,
  });

  for (const tool of tools) {
    const wrapped =
      tool.name === 'check_health' ? tool : wrapToolWithAuth(tool, options);

    server.registerTool(
      wrapped.name,
      {
        description: wrapped.description,
        inputSchema: wrapped.inputSchema,
      },
      wrapped.handler as never,
    );
  }

  for (const resource of options.staticResources ?? []) {
    server.registerResource(
      resource.name,
      resource.uri,
      {
        mimeType: resource.mimeType,
        ...(resource.description ? { description: resource.description } : {}),
      },
      resource.handler,
    );
  }

  const shouldRegisterContext =
    Boolean(options.sessionAuth) || options.enableContextResource === true;

  if (shouldRegisterContext && options.sessionAuth) {
    const sessionAuth = options.sessionAuth;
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
        const ctx = await deps.resolvers.buildWorkspaceContext(
          sessionAuth.token.userId,
          { authHeader: sessionAuth.header },
        );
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
