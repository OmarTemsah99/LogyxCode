import { describe, expect, it, jest } from '@jest/globals';
import {
  CLOUD_GRAPHQL_ENDPOINT,
  GraphQLSyncTransport,
  LOCAL_GRAPHQL_ENDPOINT,
} from '../graphql-sync.transport.js';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('GraphQLSyncTransport', () => {
  it('exposes default local and cloud endpoints', () => {
    expect(LOCAL_GRAPHQL_ENDPOINT).toBe('http://localhost:8000/graphql');
    expect(CLOUD_GRAPHQL_ENDPOINT).toBe('https://api.logyxcode.dev/graphql');
  });

  it('executes push, pull, status, and claimLocalWorkspace with bearer auth and Date parsing', async () => {
    const capturedRequests: Array<{
      url: string;
      headers: Record<string, string>;
      body: { query: string; variables: Record<string, unknown> };
    }> = [];

    const fetchImpl: typeof fetch = async (input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query: string;
        variables: Record<string, unknown>;
      };
      capturedRequests.push({
        url: String(input),
        headers: (init?.headers ?? {}) as Record<string, string>,
        body,
      });

      if (body.query.includes('pushSyncMutations')) {
        return makeJsonResponse({
          data: {
            pushSyncMutations: {
              workspaceId: 'ws_1',
              deviceId: 'dev_1',
              cursorSeq: 5,
              results: [
                {
                  mutationId: 'm_1',
                  entityType: 'document',
                  entityId: 'doc_1',
                  status: 'applied',
                  resolution: 'applied',
                  seq: 5,
                  serverVersion: 1,
                },
              ],
            },
          },
        });
      }
      if (body.query.includes('pullSyncChanges')) {
        return makeJsonResponse({
          data: {
            pullSyncChanges: {
              workspaceId: 'ws_1',
              deviceId: 'dev_1',
              nextSeq: 6,
              hasMore: false,
              changes: [
                {
                  id: 'chg_1',
                  workspaceId: 'ws_1',
                  seq: 6,
                  entityType: 'document',
                  entityId: 'doc_2',
                  operation: 'upsert',
                  payload: { id: 'doc_2' },
                  mutationId: 'm_2',
                  deviceId: 'dev_2',
                  actorId: 'u_1',
                  baseVersion: 0,
                  serverVersion: 1,
                  createdAt: '2026-12-25T12:00:00.000Z',
                },
              ],
            },
          },
        });
      }
      if (body.query.includes('syncStatus')) {
        return makeJsonResponse({
          data: {
            syncStatus: {
              workspaceId: 'ws_1',
              deviceId: 'dev_1',
              latestServerSeq: 6,
              deviceLastSeq: 6,
              pendingOutboxCount: 0,
              lastPulledAt: '2026-12-25T12:01:00.000Z',
              lastPushedAt: null,
            },
          },
        });
      }
      return makeJsonResponse({
        data: {
          claimLocalWorkspace: {
            localWorkspaceId: 'local_ws',
            cloudWorkspaceId: 'cloud_ws',
            localUserId: 'local_owner',
            cloudUserId: 'cloud_owner',
            deviceId: 'dev_1',
            cursorSeq: 12,
            remappedCounts: { documents: 2 },
          },
        },
      });
    };

    const transport = new GraphQLSyncTransport({
      endpoint: LOCAL_GRAPHQL_ENDPOINT,
      getBearerToken: async () => 'tok_abc',
      fetchImpl,
    });

    expect(transport.endpoint).toBe(LOCAL_GRAPHQL_ENDPOINT);

    const pushResult = await transport.push({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      mutations: [
        {
          mutationId: 'm_1',
          entityType: 'document',
          entityId: 'doc_1',
          operation: 'upsert',
          payload: { id: 'doc_1', name: 'Spec' },
          baseVersion: 0,
          clientUpdatedAt: '2026-12-25T11:59:00.000Z',
        },
      ],
    });
    expect(pushResult.cursorSeq).toBe(5);
    expect(capturedRequests[0]?.headers.authorization).toBe('Bearer tok_abc');

    const pullResult = await transport.pull({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
      sinceSeq: 5,
      limit: 50,
    });
    expect(pullResult.changes[0]?.createdAt).toBeInstanceOf(Date);
    expect(pullResult.changes[0]?.createdAt.toISOString()).toBe('2026-12-25T12:00:00.000Z');
    expect(capturedRequests[1]?.body.variables.limit).toBe(50);

    const statusResult = await transport.syncStatus({
      workspaceId: 'ws_1',
      deviceId: 'dev_1',
    });
    expect(statusResult.lastPulledAt).toBeInstanceOf(Date);
    expect(statusResult.lastPushedAt).toBeNull();

    const claimResult = await transport.claimLocalWorkspace({
      localWorkspaceId: 'local_ws',
      cloudWorkspaceId: 'cloud_ws',
      localUserId: 'local_owner',
      deviceId: 'dev_1',
      snapshot: { documents: [] },
    });
    expect(claimResult.remappedCounts).toEqual({ documents: 2 });
  });

  it('omits Authorization when token is null and throws on HTTP / GraphQL / empty errors', async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeJsonResponse({}, 503))
      .mockResolvedValueOnce(
        makeJsonResponse({ errors: [{ message: 'Unauthorized' }] }, 200),
      )
      .mockResolvedValueOnce(makeJsonResponse({}, 200));

    const transport = new GraphQLSyncTransport({
      endpoint: CLOUD_GRAPHQL_ENDPOINT,
      getBearerToken: () => null,
      fetchImpl,
    });

    await expect(
      transport.syncStatus({ workspaceId: 'ws', deviceId: 'dev' }),
    ).rejects.toThrow('HTTP 503');
    const firstCallInit = fetchImpl.mock.calls[0]?.[1];
    expect((firstCallInit?.headers as Record<string, string>).authorization).toBeUndefined();

    await expect(
      transport.syncStatus({ workspaceId: 'ws', deviceId: 'dev' }),
    ).rejects.toThrow('Unauthorized');

    await expect(
      transport.syncStatus({ workspaceId: 'ws', deviceId: 'dev' }),
    ).rejects.toThrow('did not contain data');
  });
});
