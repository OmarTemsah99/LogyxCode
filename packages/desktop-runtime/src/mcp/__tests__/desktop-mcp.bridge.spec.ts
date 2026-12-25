import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { NodeSqliteExecutor } from '@logyx/adapter-sqlite/node';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {
  createDesktopRuntime,
  type DesktopRuntime,
} from '../../core/desktop-runtime.js';
import type {
  McpHttpRequestEvent,
  McpHttpResponseInput,
  TauriEventEnvelope,
  TauriIpcTransport,
} from '../../core/tauri-ipc.js';
import {
  DesktopMcpBridge,
  MCP_HTTP_REQUEST_EVENT,
  generateLocalMcpToken,
  timingSafeEqualString,
} from '../desktop-mcp.bridge.js';

interface JsonRpcResponse {
  readonly jsonrpc?: string;
  readonly id?: unknown;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly code: number; readonly message: string };
}

function createMemoryTransport(): {
  transport: TauriIpcTransport;
  emit: (event: string, payload: unknown) => void;
  mcpResponses: McpHttpResponseInput[];
  bridgeReadyCalls: boolean[];
} {
  const keychain = new Map<string, string>();
  const listeners = new Map<
    string,
    Array<(event: TauriEventEnvelope<unknown>) => void>
  >();
  const mcpResponses: McpHttpResponseInput[] = [];
  const bridgeReadyCalls: boolean[] = [];

  const transport: TauriIpcTransport = {
    invoke: jest.fn(async (cmd: string, args?: Record<string, unknown>) => {
      switch (cmd) {
        case 'keychain_get':
          return keychain.get(String(args?.account)) ?? null;
        case 'keychain_set':
          keychain.set(String(args?.account), String(args?.secret));
          return null;
        case 'keychain_delete':
          return keychain.delete(String(args?.account));
        case 'keychain_get_or_create_master_key': {
          const k = String(args?.account ?? 'master-encryption-key');
          let v = keychain.get(k);
          if (!v) {
            v = 'ab'.repeat(32);
            keychain.set(k, v);
          }
          return v;
        }
        case 'sqlite_info':
          return {
            dbPath: ':memory:',
            journalMode: 'wal',
            foreignKeys: true,
          };
        case 'mcp_set_bridge_ready':
          bridgeReadyCalls.push(args?.ready === true);
          return {
            enabled: true,
            running: true,
            port: 47321,
            endpoint: 'http://127.0.0.1:47321/mcp',
            bridgeReady: args?.ready === true,
            lastError: null,
          };
        case 'mcp_http_respond':
          mcpResponses.push(args?.response as McpHttpResponseInput);
          return true;
        case 'mcp_status':
          return {
            enabled: false,
            running: false,
            port: 47321,
            endpoint: 'http://127.0.0.1:47321/mcp',
            bridgeReady: true,
            lastError: null,
          };
        case 'vault_status':
          return { vaultDir: null, watching: false };
        case 'storage_get_config':
          return {
            dataDir: '/tmp/logyx',
            defaultDataDir: '/tmp/logyx',
            isCustomDataDir: false,
            dbPath: '/tmp/logyx/.logyx/logyxcode.sqlite',
            blobsDir: '/tmp/logyx/.logyx/blobs',
            vaultDir: null,
            workspaceMirrorEnabled: false,
            mcpEnabled: false,
            mcpPort: 47321,
          };
        default:
          return null;
      }
    }),
    listen: jest.fn(async (event, handler) => {
      const list = listeners.get(event) ?? [];
      list.push(handler as (event: TauriEventEnvelope<unknown>) => void);
      listeners.set(event, list);
      return () => {
        const cur = listeners.get(event) ?? [];
        listeners.set(
          event,
          cur.filter((fn) => fn !== handler),
        );
      };
    }),
  };

  return {
    transport,
    mcpResponses,
    bridgeReadyCalls,
    emit(event, payload) {
      for (const handler of listeners.get(event) ?? []) {
        handler({ payload });
      }
    },
  };
}

function makeMcpPost(
  requestId: string,
  body: Record<string, unknown>,
  token?: string,
  sessionId?: string,
): McpHttpRequestEvent {
  const headers: Array<[string, string]> = [
    ['content-type', 'application/json'],
    ['accept', 'application/json, text/event-stream'],
  ];
  if (token) {
    headers.push(['authorization', `Bearer ${token}`]);
  }
  if (sessionId) {
    headers.push(['mcp-session-id', sessionId]);
  }
  return {
    requestId,
    method: 'POST',
    path: '/mcp',
    headers,
    body: JSON.stringify(body),
  };
}

function findRespHeader(
  res: McpHttpResponseInput,
  name: string,
): string | undefined {
  return res.headers.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
}

async function initSession(
  bridge: DesktopMcpBridge,
  token: string,
): Promise<string> {
  const initRes = await bridge.handleHttpRequest(
    makeMcpPost(
      'req-init',
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'jest-client', version: '1.0.0' },
        },
      },
      token,
    ),
  );
  expect(initRes.status).toBe(200);
  const sessionId = findRespHeader(initRes, 'mcp-session-id');
  expect(sessionId).toBeTruthy();

  const notified = await bridge.handleHttpRequest(
    makeMcpPost(
      'req-initialized',
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      token,
      sessionId,
    ),
  );
  expect(notified.status).toBe(202);
  return sessionId!;
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 2000,
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for condition');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('DesktopMcpBridge (E2E over SQLite)', () => {
  const runtimes: DesktopRuntime[] = [];

  afterEach(async () => {
    while (runtimes.length > 0) {
      const rt = runtimes.pop();
      if (rt) {
        await rt.dispose();
      }
    }
  });

  async function setupRuntime() {
    const mock = createMemoryTransport();
    const executor = new NodeSqliteExecutor(':memory:');
    const runtime = await createDesktopRuntime({
      transport: mock.transport,
      executor,
      pollIntervalMs: 60_000,
    });
    runtimes.push(runtime);
    return { runtime, mock };
  }

  it('provides WebCrypto token generation and constant-time equality', () => {
    const token = generateLocalMcpToken();
    expect(token.startsWith('lyx_local_')).toBe(true);
    expect(timingSafeEqualString(token, token)).toBe(true);
    expect(timingSafeEqualString(token, `${token}x`)).toBe(false);
    expect(timingSafeEqualString('abc', 'abd')).toBe(false);
  });

  it('rejects missing/invalid bearer tokens with 401 and GET /mcp with 405', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    await bridge.getOrCreateLocalToken();

    const getRes = await bridge.handleHttpRequest({
      requestId: 'r-get',
      method: 'GET',
      path: '/mcp',
      headers: [['accept', 'text/event-stream']],
      body: '',
    });
    expect(getRes.status).toBe(405);
    expect(findRespHeader(getRes, 'allow')).toBe('POST, DELETE');

    const unauthRes = await bridge.handleHttpRequest(
      makeMcpPost('r-noauth', { jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    );
    expect(unauthRes.status).toBe(401);

    const badRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-bad',
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        'lyx_local_invalid',
      ),
    );
    expect(badRes.status).toBe(401);
  });

  it('runs full Streamable HTTP lifecycle, persists SQLite writes, and exposes resources', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const token = await bridge.getOrCreateLocalToken();
    expect(token.startsWith('lyx_local_')).toBe(true);

    const sessionId = await initSession(bridge, token);

    const listRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-list',
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        token,
        sessionId,
      ),
    );
    expect(listRes.status).toBe(200);
    const listBody = JSON.parse(listRes.body) as JsonRpcResponse;
    const tools = (listBody.result?.tools as Array<{ name: string }>) ?? [];
    expect(tools.length).toBe(51);
    expect(tools.some((t) => t.name === 'create_document')).toBe(true);
    expect(tools.some((t) => t.name === 'search_workspace')).toBe(true);

    const wsRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-ws',
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'list_workspaces', arguments: {} },
        },
        token,
        sessionId,
      ),
    );
    expect(wsRes.status).toBe(200);
    expect(wsRes.body).toContain(runtime.workspaceId);

    const projRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-proj',
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'list_projects',
            arguments: { workspaceId: runtime.workspaceId },
          },
        },
        token,
        sessionId,
      ),
    );
    expect(projRes.status).toBe(200);
    expect(projRes.body).toContain(runtime.projectId);

    const createRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-create',
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'create_document',
            arguments: {
              name: 'MCP Architecture Note',
              projectId: runtime.projectId,
              rawContent: 'Written over Desktop Local MCP',
            },
          },
        },
        token,
        sessionId,
      ),
    );
    expect(createRes.status).toBe(200);
    const createBody = JSON.parse(createRes.body) as JsonRpcResponse;
    const createText = (
      (createBody.result?.content as Array<{ text: string }>)?.[0]?.text ?? ''
    );
    expect(createText).toContain('Document created successfully');
    const jsonMatch = createText.match(/\{[\s\S]*\}/);
    const createdDoc = JSON.parse(jsonMatch![0]) as { id: string };

    const getDocRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-getdoc',
        {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: { name: 'get_document', arguments: { id: createdDoc.id } },
        },
        token,
        sessionId,
      ),
    );
    expect(getDocRes.status).toBe(200);
    expect(getDocRes.body).toContain('MCP Architecture Note');

    const docsInSqlite = await runtime.persistence.repositories.documents.list({
      workspaceId: runtime.workspaceId,
      projectId: runtime.projectId,
    });
    expect(docsInSqlite.some((d) => d.id === createdDoc.id)).toBe(true);

    const searchRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-search',
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: {
            name: 'search_workspace',
            arguments: { query: 'MCP Architecture', workspaceId: runtime.workspaceId },
          },
        },
        token,
        sessionId,
      ),
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body).toContain('MCP Architecture Note');

    const healthRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-health',
        {
          jsonrpc: '2.0',
          id: 8,
          method: 'tools/call',
          params: { name: 'check_health', arguments: {} },
        },
        token,
        sessionId,
      ),
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toContain('Desktop Local MCP: UP');

    const ctxRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-ctx',
        {
          jsonrpc: '2.0',
          id: 9,
          method: 'resources/read',
          params: { uri: 'logyxcode://context' },
        },
        token,
        sessionId,
      ),
    );
    expect(ctxRes.status).toBe(200);
    expect(ctxRes.body).toContain(runtime.workspaceId);

    const schemaRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-schema',
        {
          jsonrpc: '2.0',
          id: 10,
          method: 'resources/read',
          params: { uri: 'file:///graphql/schema' },
        },
        token,
        sessionId,
      ),
    );
    expect(schemaRes.status).toBe(200);
    expect(schemaRes.body).toContain('type Query');

    const delRes = await bridge.handleHttpRequest({
      requestId: 'r-del',
      method: 'DELETE',
      path: '/mcp',
      headers: [
        ['authorization', `Bearer ${token}`],
        ['mcp-session-id', sessionId],
      ],
      body: '',
    });
    expect(delRes.status).toBe(200);

    const afterDel = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-after-del',
        { jsonrpc: '2.0', id: 11, method: 'tools/list' },
        token,
        sessionId,
      ),
    );
    expect(afterDel.status).toBe(404);
  });

  it('supports read-write lyx_live_ keys and enforces read-only blocking on lyx_live_ro_ keys', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;

    const rwKey = await runtime.kernel.executeCommand<{ key: string }>(
      'apiKeys.create',
      { name: 'RW Key', readOnly: false },
      runtime.actor,
    );
    const roKey = await runtime.kernel.executeCommand<{ key: string }>(
      'apiKeys.create',
      { name: 'RO Key', readOnly: true },
      runtime.actor,
    );

    const rwSession = await initSession(bridge, rwKey.key);
    const rwCreate = await bridge.handleHttpRequest(
      makeMcpPost(
        'rw-create',
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'create_document',
            arguments: { name: 'From RW Key', projectId: runtime.projectId },
          },
        },
        rwKey.key,
        rwSession,
      ),
    );
    expect(rwCreate.status).toBe(200);
    expect(rwCreate.body).toContain('Document created successfully');

    const roSession = await initSession(bridge, roKey.key);

    const roList = await bridge.handleHttpRequest(
      makeMcpPost(
        'ro-list',
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'list_workspaces', arguments: {} },
        },
        roKey.key,
        roSession,
      ),
    );
    expect(roList.status).toBe(200);
    expect(roList.body).toContain(runtime.workspaceId);

    const roWrite = await bridge.handleHttpRequest(
      makeMcpPost(
        'ro-write',
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'create_document',
            arguments: { name: 'Blocked', projectId: runtime.projectId },
          },
        },
        roKey.key,
        roSession,
      ),
    );
    expect(roWrite.status).toBe(200);
    const roWriteBody = JSON.parse(roWrite.body) as JsonRpcResponse;
    expect(roWriteBody.result?.isError).toBe(true);
    expect(roWrite.body).toContain('Read-only API keys (lyx_live_ro_)');

    const roGqlMutation = await bridge.handleHttpRequest(
      makeMcpPost(
        'ro-gql-mut',
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'graphql_query',
            arguments: {
              query: `mutation { createProject(createProjectInput: { name: "Nope", workspaceId: "${runtime.workspaceId}" }) { id } }`,
            },
          },
        },
        roKey.key,
        roSession,
      ),
    );
    expect(roGqlMutation.status).toBe(200);
    const roGqlBody = JSON.parse(roGqlMutation.body) as JsonRpcResponse;
    expect(roGqlBody.result?.isError).toBe(true);
    expect(roGqlMutation.body).toContain('Read-only API keys (lyx_live_ro_)');
  });

  it('invalidates old tokens and active sessions immediately on regenerateLocalToken()', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const oldToken = await bridge.getOrCreateLocalToken();
    const sessionId = await initSession(bridge, oldToken);

    const newToken = await bridge.regenerateLocalToken();
    expect(newToken).not.toBe(oldToken);
    expect(newToken.startsWith('lyx_local_')).toBe(true);

    const rejected = await bridge.handleHttpRequest(
      makeMcpPost(
        'r-old',
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        oldToken,
        sessionId,
      ),
    );
    expect(rejected.status).toBe(401);

    const newSession = await initSession(bridge, newToken);
    expect(newSession).toBeTruthy();
  });

  it('handles event-driven mcp:http-request IPC loop and responds via mcp_http_respond', async () => {
    const { runtime, mock } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const token = await bridge.getOrCreateLocalToken();

    await bridge.start();
    expect(mock.bridgeReadyCalls).toContain(true);

    mock.emit(
      MCP_HTTP_REQUEST_EVENT,
      makeMcpPost(
        'ipc-init-1',
        {
          jsonrpc: '2.0',
          id: 99,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'ipc-client', version: '1.0.0' },
          },
        },
        token,
      ),
    );

    await waitForCondition(() => mock.mcpResponses.length === 1);
    const resp = mock.mcpResponses[0]!;
    expect(resp.requestId).toBe('ipc-init-1');
    expect(resp.status).toBe(200);
    expect(findRespHeader(resp, 'mcp-session-id')).toBeTruthy();

    await bridge.dispose();
    expect(mock.bridgeReadyCalls[mock.bridgeReadyCalls.length - 1]).toBe(false);
  });

  it('publishes desktop:local-data-changed only after successful MCP mutations', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const token = await bridge.getOrCreateLocalToken();
    const sessionId = await initSession(bridge, token);

    const seen: Array<unknown> = [];
    const unsubscribe = runtime.events.subscribe(
      'desktop:local-data-changed',
      (payload) => {
        seen.push(payload);
      },
    );

    const queryRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'ev-query',
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'list_workspaces', arguments: {} },
        },
        token,
        sessionId,
      ),
    );
    expect(queryRes.status).toBe(200);
    expect(seen).toHaveLength(0);

    const mutRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'ev-mut',
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'create_document',
            arguments: { name: 'Triggers Live Refresh', projectId: runtime.projectId },
          },
        },
        token,
        sessionId,
      ),
    );
    expect(mutRes.status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      source: 'mcp',
      workspaceId: runtime.workspaceId,
    });

    unsubscribe();
  });

  it('rehydrates an unknown pre-restart mcp-session-id for authenticated requests and reuses it', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const token = await bridge.getOrCreateLocalToken();
    const staleSessionId = 'pre-restart-session-123';

    const handleRequestSpy = jest.spyOn(
      WebStandardStreamableHTTPServerTransport.prototype,
      'handleRequest',
    );
    try {
      const firstRes = await bridge.handleHttpRequest(
        makeMcpPost(
          'rehydrate-health-1',
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'check_health', arguments: {} },
          },
          token,
          staleSessionId,
        ),
      );
      expect(firstRes.status).toBe(200);
      expect(firstRes.body).toContain('Desktop Local MCP: UP');
      expect(handleRequestSpy).toHaveBeenCalledTimes(3);
      const firstInstance = handleRequestSpy.mock.instances[0];

      const followUpRes = await bridge.handleHttpRequest(
        makeMcpPost(
          'rehydrate-health-2',
          {
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: { name: 'check_health', arguments: {} },
          },
          token,
          staleSessionId,
        ),
      );
      expect(followUpRes.status).toBe(200);
      expect(followUpRes.body).toContain('Desktop Local MCP: UP');
      expect(handleRequestSpy).toHaveBeenCalledTimes(4);
      expect(handleRequestSpy.mock.instances[3]).toBe(firstInstance);
    } finally {
      handleRequestSpy.mockRestore();
    }
  });

  it('returns 404 without rehydrating after explicit DELETE of a session', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    const token = await bridge.getOrCreateLocalToken();
    const sessionId = await initSession(bridge, token);

    const delRes = await bridge.handleHttpRequest({
      requestId: 'del-explicit',
      method: 'DELETE',
      path: '/mcp',
      headers: [
        ['authorization', `Bearer ${token}`],
        ['mcp-session-id', sessionId],
      ],
      body: '',
    });
    expect(delRes.status).toBe(200);

    const afterDelRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'after-explicit-del',
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'check_health', arguments: {} },
        },
        token,
        sessionId,
      ),
    );
    expect(afterDelRes.status).toBe(404);
    expect(afterDelRes.body).toContain('Session unknown or expired');
  });

  it('returns 401 for unauthenticated or invalid bearer token with a stale mcp-session-id', async () => {
    const { runtime } = await setupRuntime();
    const bridge = runtime.mcpBridge;
    await bridge.getOrCreateLocalToken();
    const staleSessionId = 'stale-unauth-session-456';

    const unauthRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'stale-noauth',
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'check_health', arguments: {} },
        },
        undefined,
        staleSessionId,
      ),
    );
    expect(unauthRes.status).toBe(401);

    const invalidRes = await bridge.handleHttpRequest(
      makeMcpPost(
        'stale-badauth',
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'check_health', arguments: {} },
        },
        'lyx_local_invalid',
        staleSessionId,
      ),
    );
    expect(invalidRes.status).toBe(401);
  });
});
