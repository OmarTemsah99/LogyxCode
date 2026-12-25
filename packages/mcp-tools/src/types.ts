import type { z } from 'zod';

export interface McpUser {
  readonly id: string;
  readonly name: string | null;
  readonly email: string;
  readonly image: string | null;
}

export interface VerifiedMcpToken {
  readonly userId: string;
  readonly user: McpUser;
  readonly readOnly?: boolean;
}

export interface McpRequestContext {
  readonly authHeader?: string;
  readonly verifiedToken?: VerifiedMcpToken;
  readonly _meta?: {
    readonly headers?: Record<string, string | undefined>;
  };
}

export type GraphQLExecuteFn = <T = unknown>(
  query: string,
  variables?: Record<string, unknown>,
  extra?: McpRequestContext,
) => Promise<T>;

export interface McpToolContentBlock {
  readonly type: 'text';
  readonly text: string;
}

export interface McpToolResult {
  readonly content: McpToolContentBlock[];
  readonly isError?: boolean;
}

export interface LogyxMcpTool<TArgs = Record<string, unknown>> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodRawShape;
  handler: (args: TArgs, extra: McpRequestContext) => Promise<McpToolResult>;
}

export interface McpStaticResource {
  readonly uri: string;
  readonly name: string;
  readonly description?: string;
  readonly mimeType: string;
  handler: () => Promise<{
    contents: Array<{
      uri: string;
      mimeType: string;
      text: string;
    }>;
  }>;
}

export interface ResolvedResource {
  readonly id: string;
  readonly name: string;
}

export interface WorkspaceContext {
  readonly active_workspace: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
  } | null;
  readonly recent: Array<{
    readonly id: string;
    readonly type: 'document' | 'ticket';
    readonly title: string;
    readonly updatedAt: string;
  }>;
  readonly pinned: Array<{
    readonly id: string;
    readonly type: 'document';
    readonly title: string;
  }>;
}

export interface McpResourceResolvers {
  resolveWorkspace(
    hint: string,
    userId: string,
    extra?: McpRequestContext,
  ): Promise<{ id: string; name: string } | null>;
  resolveProject(
    hint: string,
    userId: string,
    workspaceId?: string,
    extra?: McpRequestContext,
  ): Promise<{ id: string; name: string } | null>;
  resolveDocument(
    hint: string,
    userId: string,
    projectId?: string,
    extra?: McpRequestContext,
  ): Promise<{ id: string; name: string } | null>;
  resolveTicket(
    hint: string,
    userId: string,
    projectId?: string,
    extra?: McpRequestContext,
  ): Promise<{ id: string; title: string } | null>;
  resolveFolder(
    hint: string,
    userId: string,
    projectId?: string,
    extra?: McpRequestContext,
  ): Promise<{ id: string; name: string } | null>;
  buildWorkspaceContext(
    userId: string,
    extra?: McpRequestContext,
  ): Promise<WorkspaceContext>;
}

export interface McpToolDeps {
  readonly gqlRequest: GraphQLExecuteFn;
  readonly resolvers: McpResourceResolvers;
}
