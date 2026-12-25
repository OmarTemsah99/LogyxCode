import type { ApiKeyWithUser, LoggerPort } from '@logyx/core';
import {
  createLogyxMcpServer,
  type GraphQLExecuteFn,
  type McpStaticResource,
  type VerifiedMcpToken,
} from '@logyx/mcp-tools';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { Kind, parse } from 'graphql';
import {
  invokeMcpHttpRespond,
  invokeMcpSetBridgeReady,
  type McpHttpRequestEvent,
  type McpHttpResponseInput,
  type TauriUnlistenFn,
} from '../core/tauri-ipc.js';
import {
  DESKTOP_LOCAL_DATA_CHANGED_EVENT,
  type DesktopLocalDataChangedPayload,
  type DesktopRuntime,
} from '../core/desktop-runtime.js';
import {
  createLocalGraphQLExecutor,
  type LocalGraphQLExecutor,
} from '../graphql/local-graphql-executor.js';
import { LOGYX_GRAPHQL_SDL } from '../graphql/schema-sdl.js';

export const DEFAULT_LOCAL_MCP_PORT = 47321;
export const DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT = 'local-mcp-bearer-token';
export const LOCAL_MCP_TOKEN_PREFIX = 'lyx_local_';
export const MCP_HTTP_REQUEST_EVENT = 'mcp:http-request';

const MAX_ACTIVE_SESSIONS = 32;
const MAX_TERMINATED_SESSIONS = 256;
const SESSION_IDLE_TTL_MS = 60 * 60 * 1000;

interface AuthenticatedPrincipal {
  readonly kind: 'local-token' | 'api-key';
  readonly fingerprint: string;
  readonly header: string;
  readonly token: VerifiedMcpToken;
}

interface ManagedMcpSession {
  readonly server: McpServer;
  readonly transport: WebStandardStreamableHTTPServerTransport;
  readonly principalKind: 'local-token' | 'api-key';
  readonly principalFingerprint: string;
  lastActiveAt: number;
}

export interface DesktopMcpBridgeOptions {
  readonly runtime: DesktopRuntime;
  readonly executor?: LocalGraphQLExecutor;
  readonly logger?: LoggerPort;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function generateLocalMcpToken(): string {
  const bytes = new Uint8Array(new ArrayBuffer(32));
  globalThis.crypto.getRandomValues(bytes);
  return `${LOCAL_MCP_TOKEN_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

async function fingerprintToken(raw: string): Promise<string> {
  const encoded = new TextEncoder().encode(raw);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const view = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += (view[i] ?? 0).toString(16).padStart(2, '0');
  }
  return hex;
}

function findHeader(
  headers: ReadonlyArray<readonly [string, string]>,
  targetName: string,
): string | undefined {
  const lower = targetName.toLowerCase();
  for (const [name, value] of headers) {
    if (name.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

function jsonRpcErrorResponse(
  requestId: string,
  status: number,
  code: number,
  message: string,
  extraHeaders: Array<[string, string]> = [],
): McpHttpResponseInput {
  return {
    requestId,
    status,
    headers: [['content-type', 'application/json'], ...extraHeaders],
    body: JSON.stringify({
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    }),
  };
}

function hasInitializeMessage(parsedBody: unknown): boolean {
  if (Array.isArray(parsedBody)) {
    return parsedBody.some(
      (item) =>
        item !== null &&
        typeof item === 'object' &&
        (item as Record<string, unknown>).method === 'initialize',
    );
  }
  return (
    parsedBody !== null &&
    typeof parsedBody === 'object' &&
    (parsedBody as Record<string, unknown>).method === 'initialize'
  );
}

function buildGraphqlSchemaResource(): McpStaticResource {
  return {
    uri: 'file:///graphql/schema',
    name: 'GraphQL Schema',
    description: 'The LogyxCode GraphQL schema supported by this Desktop app.',
    mimeType: 'text/plain',
    handler: async () => ({
      contents: [
        {
          uri: 'file:///graphql/schema',
          mimeType: 'text/plain',
          text: LOGYX_GRAPHQL_SDL,
        },
      ],
    }),
  };
}

function buildNormalizedHeaders(
  rawHeaders: ReadonlyArray<readonly [string, string]>,
  method: string,
): Headers {
  const headers = new Headers();
  for (const [name, value] of rawHeaders) {
    headers.set(name, value);
  }
  if (method === 'POST') {
    const accept = headers.get('accept') ?? '';
    if (
      !accept.includes('application/json') ||
      !accept.includes('text/event-stream')
    ) {
      headers.set('accept', 'application/json, text/event-stream');
    }
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }
  }
  return headers;
}

export class DesktopMcpBridge {
  private readonly runtime: DesktopRuntime;
  private readonly executor: LocalGraphQLExecutor;
  private readonly logger?: LoggerPort;
  private readonly sessions = new Map<string, ManagedMcpSession>();
  private readonly terminatedSessions = new Set<string>();
  private unlisten: TauriUnlistenFn | null = null;
  private started = false;

  constructor(options: DesktopMcpBridgeOptions) {
    this.runtime = options.runtime;
    this.executor = options.executor ?? createLocalGraphQLExecutor(options.runtime);
    this.logger = options.logger;
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    try {
      this.unlisten = await this.runtime.transport.listen<McpHttpRequestEvent>(
        MCP_HTTP_REQUEST_EVENT,
        (envelope) => {
          void this.dispatchAndRespond(envelope.payload);
        },
      );
      await invokeMcpSetBridgeReady(this.runtime.transport.invoke, true);
    } catch (error) {
      this.started = false;
      this.unlisten?.();
      this.unlisten = null;
      throw error;
    }
  }

  async dispose(): Promise<void> {
    this.started = false;
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
    this.terminatedSessions.clear();
    await this.closeAllSessions();
    try {
      await invokeMcpSetBridgeReady(this.runtime.transport.invoke, false);
    } catch {
      // Host may already be shutting down or running under a minimal test transport.
    }
  }

  async getOrCreateLocalToken(): Promise<string> {
    const existing = await this.runtime.keychain.get(
      DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT,
    );
    if (existing && existing.length > 0) {
      return existing;
    }
    const created = generateLocalMcpToken();
    await this.runtime.keychain.set(DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT, created);
    return created;
  }

  async regenerateLocalToken(): Promise<string> {
    const next = generateLocalMcpToken();
    await this.runtime.keychain.set(DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT, next);
    await this.closeSessionsByKind('local-token');
    return next;
  }

  private async dispatchAndRespond(req: McpHttpRequestEvent): Promise<void> {
    try {
      const response = await this.handleHttpRequest(req);
      await invokeMcpHttpRespond(this.runtime.transport.invoke, response);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Internal MCP bridge error';
      this.logger?.error('[desktop-mcp] request failed', { message });
      try {
        await invokeMcpHttpRespond(
          this.runtime.transport.invoke,
          jsonRpcErrorResponse(req.requestId, 500, -32603, message),
        );
      } catch {
        // Channel may already have timed out on the Rust side.
      }
    }
  }

  private async authenticateRequest(
    rawHeaders: ReadonlyArray<readonly [string, string]>,
  ): Promise<AuthenticatedPrincipal | null> {
    const authHeader = findHeader(rawHeaders, 'authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const rawToken = authHeader.slice('Bearer '.length).trim();
    if (!rawToken) {
      return null;
    }

    const storedLocalToken = await this.runtime.keychain.get(
      DEFAULT_LOCAL_MCP_TOKEN_ACCOUNT,
    );
    if (
      storedLocalToken &&
      timingSafeEqualString(rawToken, storedLocalToken)
    ) {
      const fingerprint = await fingerprintToken(rawToken);
      return {
        kind: 'local-token',
        fingerprint,
        header: authHeader,
        token: {
          userId: this.runtime.userId,
          user: {
            id: this.runtime.userId,
            name: this.runtime.actor.name ?? 'Local Owner',
            email: this.runtime.actor.email ?? 'local@logyxcode.desktop',
            image: null,
          },
          readOnly: false,
        },
      };
    }

    if (rawToken.startsWith('lyx_live_')) {
      const apiKey = await this.runtime.kernel.executeQuery<ApiKeyWithUser | null>(
        'apiKeys.verify',
        { rawKey: rawToken },
        this.runtime.actor,
      );
      if (!apiKey || !apiKey.user) {
        return null;
      }
      const fingerprint = await fingerprintToken(rawToken);
      return {
        kind: 'api-key',
        fingerprint,
        header: authHeader,
        token: {
          userId: apiKey.user.id,
          user: {
            id: apiKey.user.id,
            name: apiKey.user.name,
            email: apiKey.user.email,
            image: apiKey.user.image,
          },
          readOnly: apiKey.prefix.startsWith('lyx_live_ro_'),
        },
      };
    }

    return null;
  }

  private createLocalGqlFn(principal: AuthenticatedPrincipal): GraphQLExecuteFn {
    return async <T = unknown>(
      query: string,
      variables?: Record<string, unknown>,
    ): Promise<T> => {
      const document = parse(query);
      const operationDef = document.definitions.find(
        (def) =>
          def.kind === Kind.OPERATION_DEFINITION &&
          def.operation === 'mutation',
      );
      const isMutation = Boolean(operationDef);
      if (principal.token.readOnly && isMutation) {
        throw new McpError(
          ErrorCode.InvalidRequest,
          'Read-only API keys (lyx_live_ro_) cannot execute write mutations',
        );
      }

      const result = await this.executor.execute({
        document,
        variables: variables ?? {},
        workspaceId: this.runtime.workspaceId,
        actor: this.runtime.actor,
      });

      if (result.errors && result.errors.length > 0) {
        const message = result.errors.map((err) => err.message).join('; ');
        throw new McpError(
          ErrorCode.InternalError,
          `GraphQL Errors: ${message}`,
        );
      }

      if (isMutation) {
        const operation =
          operationDef && operationDef.kind === Kind.OPERATION_DEFINITION
            ? operationDef.name?.value
            : undefined;
        const payload: DesktopLocalDataChangedPayload = {
          source: 'mcp',
          workspaceId: this.runtime.workspaceId,
          ...(operation ? { operation } : {}),
        };
        void this.runtime.events
          .publish(DESKTOP_LOCAL_DATA_CHANGED_EVENT, payload)
          .catch(() => undefined);
      }

      return result.data as T;
    };
  }

  private async buildLocalHealthReport(): Promise<string> {
    const syncState = this.runtime.syncController.getState();
    let sqliteLine = 'SQLite: OK';
    try {
      const info = await this.runtime.sqliteInfo();
      sqliteLine = `SQLite: UP (${info.journalMode.toUpperCase()}, FK: ${info.foreignKeys ? 'ON' : 'OFF'})`;
    } catch {
      sqliteLine = 'SQLite: UNKNOWN';
    }
    return [
      'Desktop Local MCP: UP',
      sqliteLine,
      `Sync: ${syncState.status}`,
    ].join('\n');
  }

  private async evictExpiredAndOverflowSessions(): Promise<void> {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt > SESSION_IDLE_TTL_MS) {
        this.sessions.delete(id);
        await session.transport.close().catch(() => undefined);
      }
    }
    while (this.sessions.size >= MAX_ACTIVE_SESSIONS) {
      let oldestId: string | null = null;
      let oldestTime = Number.POSITIVE_INFINITY;
      for (const [id, session] of this.sessions.entries()) {
        if (session.lastActiveAt < oldestTime) {
          oldestTime = session.lastActiveAt;
          oldestId = id;
        }
      }
      if (!oldestId) {
        break;
      }
      const oldest = this.sessions.get(oldestId);
      this.sessions.delete(oldestId);
      if (oldest) {
        await oldest.transport.close().catch(() => undefined);
      }
    }
  }

  private async closeSessionsByKind(
    kind: 'local-token' | 'api-key',
  ): Promise<void> {
    const toClose: ManagedMcpSession[] = [];
    for (const [id, session] of this.sessions.entries()) {
      if (session.principalKind === kind) {
        this.sessions.delete(id);
        toClose.push(session);
      }
    }
    await Promise.all(
      toClose.map((s) => s.transport.close().catch(() => undefined)),
    );
  }

  private async closeAllSessions(): Promise<void> {
    const all = Array.from(this.sessions.values());
    this.sessions.clear();
    await Promise.all(
      all.map((s) => s.transport.close().catch(() => undefined)),
    );
  }

  private recordTerminatedSession(sessionId: string): void {
    this.terminatedSessions.delete(sessionId);
    this.terminatedSessions.add(sessionId);
    if (this.terminatedSessions.size > MAX_TERMINATED_SESSIONS) {
      const oldest = this.terminatedSessions.values().next().value;
      if (oldest !== undefined) {
        this.terminatedSessions.delete(oldest);
      }
    }
  }

  private async createConnectedSession(
    principal: AuthenticatedPrincipal,
    fixedSessionId?: string,
  ): Promise<{
    server: McpServer;
    transport: WebStandardStreamableHTTPServerTransport;
  }> {
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => fixedSessionId ?? globalThis.crypto.randomUUID(),
      enableJsonResponse: true,
    });
    transport.onclose = () => {
      if (
        transport.sessionId &&
        this.sessions.get(transport.sessionId)?.transport === transport
      ) {
        this.sessions.delete(transport.sessionId);
      }
    };

    const server = createLogyxMcpServer({
      serverName: 'LogyxCode Desktop Local MCP',
      serverVersion: '0.1.0',
      gqlRequest: this.createLocalGqlFn(principal),
      checkHealth: () => this.buildLocalHealthReport(),
      sessionAuth: { token: principal.token, header: principal.header },
      staticResources: [buildGraphqlSchemaResource()],
    });

    await server.connect(transport);
    return { server, transport };
  }

  private async rehydrateSession(
    url: string,
    principal: AuthenticatedPrincipal,
    sessionId: string,
  ): Promise<ManagedMcpSession> {
    const { server, transport } = await this.createConnectedSession(
      principal,
      sessionId,
    );
    try {
      const initPayload = {
        jsonrpc: '2.0',
        id: '__rehydrate__',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'rehydrated-client', version: '1.0.0' },
        },
      };
      const initReq = new Request(url, {
        method: 'POST',
        headers: new Headers({
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json',
          authorization: principal.header,
        }),
        body: JSON.stringify(initPayload),
      });
      const initRes = await transport.handleRequest(initReq, {
        parsedBody: initPayload,
      });
      if (initRes.status !== 200) {
        throw new Error(
          `Failed to rehydrate MCP session: initialize returned HTTP ${initRes.status}`,
        );
      }

      const initializedPayload = {
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      };
      const initializedReq = new Request(url, {
        method: 'POST',
        headers: new Headers({
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json',
          authorization: principal.header,
          'mcp-session-id': sessionId,
        }),
        body: JSON.stringify(initializedPayload),
      });
      const initializedRes = await transport.handleRequest(initializedReq, {
        parsedBody: initializedPayload,
      });
      if (initializedRes.status >= 400) {
        throw new Error(
          `Failed to rehydrate MCP session: notifications/initialized returned HTTP ${initializedRes.status}`,
        );
      }

      const session: ManagedMcpSession = {
        server,
        transport,
        principalKind: principal.kind,
        principalFingerprint: principal.fingerprint,
        lastActiveAt: Date.now(),
      };
      this.sessions.set(sessionId, session);
      return session;
    } catch (error) {
      await transport.close().catch(() => undefined);
      throw error;
    }
  }

  private async toBridgeResponse(
    requestId: string,
    webResponse: Response,
  ): Promise<McpHttpResponseInput> {
    const body = await webResponse.text();
    return {
      requestId,
      status: webResponse.status,
      headers: Array.from(webResponse.headers.entries()),
      body,
    };
  }

  async handleHttpRequest(
    req: McpHttpRequestEvent,
  ): Promise<McpHttpResponseInput> {
    const method = req.method.toUpperCase();

    if (method === 'GET') {
      return jsonRpcErrorResponse(
        req.requestId,
        405,
        -32000,
        'Method not allowed: standalone SSE streams are not enabled on Desktop Local MCP',
        [['allow', 'POST, DELETE']],
      );
    }

    if (method !== 'POST' && method !== 'DELETE') {
      return jsonRpcErrorResponse(
        req.requestId,
        405,
        -32000,
        'Method not allowed',
        [['allow', 'POST, DELETE']],
      );
    }

    const principal = await this.authenticateRequest(req.headers);
    if (!principal) {
      return jsonRpcErrorResponse(
        req.requestId,
        401,
        -32099,
        'Unauthorized: Invalid API key or local MCP token',
      );
    }

    const sessionId = findHeader(req.headers, 'mcp-session-id');
    const url = `http://127.0.0.1${req.path.startsWith('/') ? req.path : `/${req.path}`}`;
    const headers = buildNormalizedHeaders(req.headers, method);

    if (method === 'DELETE') {
      const existing = sessionId ? this.sessions.get(sessionId) : undefined;
      if (!existing || existing.principalFingerprint !== principal.fingerprint) {
        return jsonRpcErrorResponse(
          req.requestId,
          404,
          -32001,
          'Session unknown or expired',
        );
      }
      const webReq = new Request(url, { method, headers });
      const webRes = await existing.transport.handleRequest(webReq);
      this.sessions.delete(sessionId!);
      this.recordTerminatedSession(sessionId!);
      await existing.transport.close().catch(() => undefined);
      return this.toBridgeResponse(req.requestId, webRes);
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(req.body);
    } catch {
      return jsonRpcErrorResponse(
        req.requestId,
        400,
        -32700,
        'Parse error: Invalid JSON',
      );
    }

    const isInitialize = hasInitializeMessage(parsedBody);
    const webReq = new Request(url, {
      method: 'POST',
      headers,
      body: req.body,
    });

    if (sessionId && !isInitialize) {
      const existing = this.sessions.get(sessionId);
      if (existing) {
        if (existing.principalFingerprint !== principal.fingerprint) {
          return jsonRpcErrorResponse(
            req.requestId,
            404,
            -32001,
            'Session unknown or expired',
          );
        }
        existing.lastActiveAt = Date.now();
        const webRes = await existing.transport.handleRequest(webReq, {
          parsedBody,
        });
        return this.toBridgeResponse(req.requestId, webRes);
      }

      if (this.terminatedSessions.has(sessionId)) {
        return jsonRpcErrorResponse(
          req.requestId,
          404,
          -32001,
          'Session unknown or expired',
        );
      }

      await this.evictExpiredAndOverflowSessions();
      const recovered = await this.rehydrateSession(url, principal, sessionId);
      recovered.lastActiveAt = Date.now();
      const webRes = await recovered.transport.handleRequest(webReq, {
        parsedBody,
      });
      return this.toBridgeResponse(req.requestId, webRes);
    }

    if (!isInitialize) {
      return jsonRpcErrorResponse(
        req.requestId,
        400,
        -32000,
        'Bad Request: Missing Mcp-Session-Id header. Send initialize first.',
      );
    }

    if (sessionId && this.sessions.has(sessionId)) {
      const old = this.sessions.get(sessionId)!;
      this.sessions.delete(sessionId);
      await old.transport.close().catch(() => undefined);
    }

    await this.evictExpiredAndOverflowSessions();

    const { server, transport } = await this.createConnectedSession(principal);
    const webRes = await transport.handleRequest(webReq, { parsedBody });

    if (transport.sessionId) {
      this.sessions.set(transport.sessionId, {
        server,
        transport,
        principalKind: principal.kind,
        principalFingerprint: principal.fingerprint,
        lastActiveAt: Date.now(),
      });
    }

    return this.toBridgeResponse(req.requestId, webRes);
  }
}
