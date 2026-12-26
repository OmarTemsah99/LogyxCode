import { describe, expect, it, jest } from '@jest/globals';
import {
  connectWithApiKey,
  connectWithBearerToken,
  fetchRemoteWorkspacePlanStatus,
  fetchRemoteWorkspaces,
  isManagedCloudHost,
  normalizeBearerToken,
  normalizeServerOrigin,
  signInToCloudServer,
} from '../cloud-auth.client.js';
import {
  createTauriFetch,
  invokeNetHttpRequest,
} from '../tauri-ipc.js';

function makeJsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('cloud-auth.client', () => {
  describe('normalizeServerOrigin', () => {
    it('normalizes base URLs, trailing slashes, /graphql suffixes, and subpaths', () => {
      expect(normalizeServerOrigin('http://localhost:8000')).toEqual({
        origin: 'http://localhost:8000',
        graphqlEndpoint: 'http://localhost:8000/graphql',
      });
      expect(normalizeServerOrigin('  http://localhost:8000/  ')).toEqual({
        origin: 'http://localhost:8000',
        graphqlEndpoint: 'http://localhost:8000/graphql',
      });
      expect(normalizeServerOrigin('https://api.logyxcode.dev/graphql')).toEqual(
        {
          origin: 'https://api.logyxcode.dev',
          graphqlEndpoint: 'https://api.logyxcode.dev/graphql',
        },
      );
      expect(
        normalizeServerOrigin('https://selfhosted.example.com/logyx/graphql/'),
      ).toEqual({
        origin: 'https://selfhosted.example.com/logyx',
        graphqlEndpoint: 'https://selfhosted.example.com/logyx/graphql',
      });
    });

    it('rejects empty, malformed, and non-http(s) URLs', () => {
      expect(() => normalizeServerOrigin('   ')).toThrow('required');
      expect(() => normalizeServerOrigin('not-a-url')).toThrow(
        'Invalid server URL',
      );
      expect(() => normalizeServerOrigin('ftp://example.com')).toThrow(
        'Only http:// and https://',
      );
      expect(() => normalizeServerOrigin('javascript:alert(1)')).toThrow(
        'Only http:// and https://',
      );
    });
  });

  describe('isManagedCloudHost', () => {
    it('recognizes managed LogyxCode Cloud hosts and excludes local/self-hosted hosts', () => {
      expect(isManagedCloudHost('https://api.logyxcode.dev/graphql')).toBe(true);
      expect(isManagedCloudHost('https://logyxcode.dev')).toBe(true);
      expect(isManagedCloudHost('https://staging.logyxcode.dev/graphql')).toBe(
        true,
      );
      expect(isManagedCloudHost('https://logyxcode-api.onrender.com/graphql')).toBe(
        true,
      );

      expect(isManagedCloudHost('http://localhost:8000/graphql')).toBe(false);
      expect(isManagedCloudHost('http://127.0.0.1:8000/graphql')).toBe(false);
      expect(isManagedCloudHost('https://notes.mycompany.com/graphql')).toBe(
        false,
      );
      expect(isManagedCloudHost('')).toBe(false);
      expect(isManagedCloudHost(null)).toBe(false);
      expect(isManagedCloudHost('not-a-url')).toBe(false);
    });
  });

  describe('signInToCloudServer', () => {
    it('extracts bearer token from set-auth-token response header', async () => {
      const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('https://api.logyxcode.dev/api/auth/sign-in/email');
        expect(init?.method).toBe('POST');
        expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
        expect(JSON.parse(String(init?.body))).toEqual({
          email: 'ada@example.com',
          password: 'secret',
        });
        return makeJsonResponse(
          {
            user: {
              id: 'u_1',
              name: 'Ada Lovelace',
              email: 'ada@example.com',
              image: 'https://cdn.example.com/ada.png',
            },
          },
          200,
          { 'set-auth-token': 'header-bearer-token' },
        );
      });

      const result = await signInToCloudServer({
        serverUrl: 'https://api.logyxcode.dev/graphql',
        email: '  ada@example.com ',
        password: 'secret',
        fetchImpl,
      });

      expect(result).toEqual({
        token: 'header-bearer-token',
        user: {
          id: 'u_1',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          image: 'https://cdn.example.com/ada.png',
        },
        serverOrigin: 'https://api.logyxcode.dev',
        graphqlEndpoint: 'https://api.logyxcode.dev/graphql',
      });
    });

    it('falls back to JSON body token when header is absent', async () => {
      const fetchImpl = jest.fn<typeof fetch>(async () =>
        makeJsonResponse({
          token: 'body-bearer-token',
          user: { id: 'u_2' },
        }),
      );

      const result = await signInToCloudServer({
        serverUrl: 'http://localhost:8000',
        email: 'dev@local.test',
        password: 'pw',
        fetchImpl,
      });

      expect(result.token).toBe('body-bearer-token');
      expect(result.user).toEqual({
        id: 'u_2',
        name: null,
        email: 'dev@local.test',
        image: null,
      });
    });

    it('throws clear user-facing errors for validation, 401/403, missing token, and CORS/network failure', async () => {
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: ' ',
          password: 'pw',
        }),
      ).rejects.toThrow('Email is required');
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: '',
        }),
      ).rejects.toThrow('Password is required');

      const networkFetch = jest.fn<typeof fetch>(async () => {
        throw new TypeError('Load failed');
      });
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'pw',
          fetchImpl: networkFetch,
        }),
      ).rejects.toThrow('CORS');

      const statusFetch = jest
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({}, 401))
        .mockResolvedValueOnce(
          makeJsonResponse({ message: 'Invalid credentials' }, 401),
        )
        .mockResolvedValueOnce(makeJsonResponse({}, 403))
        .mockResolvedValueOnce(makeJsonResponse({ error: 'Server busy' }, 503))
        .mockResolvedValueOnce(new Response('not json', { status: 200 }));

      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'wrong',
          fetchImpl: statusFetch,
        }),
      ).rejects.toThrow('Invalid email or password');
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'wrong',
          fetchImpl: statusFetch,
        }),
      ).rejects.toThrow('Invalid credentials');
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'wrong',
          fetchImpl: statusFetch,
        }),
      ).rejects.toThrow('Access denied');
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'pw',
          fetchImpl: statusFetch,
        }),
      ).rejects.toThrow('Server busy');
      await expect(
        signInToCloudServer({
          serverUrl: 'http://localhost:8000',
          email: 'a@b.com',
          password: 'pw',
          fetchImpl: statusFetch,
        }),
      ).rejects.toThrow('set-auth-token');
    });
  });

  describe('fetchRemoteWorkspaces', () => {
    it('queries myOrganizations with Bearer auth and maps summaries', async () => {
      const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('http://localhost:8000/graphql');
        expect(init?.headers).toEqual({
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok_123',
        });
        expect(String(init?.body)).toContain('GetMyOrganizations');
        return makeJsonResponse({
          data: {
            myOrganizations: [
              { id: 'org_1', name: 'Core Team', slug: 'core', logo: null },
              {
                id: 'org_2',
                name: 'Docs',
                slug: 'docs',
                logo: 'https://cdn.example.com/docs.png',
              },
              { invalid: true },
            ],
          },
        });
      });

      const workspaces = await fetchRemoteWorkspaces({
        graphqlEndpoint: 'http://localhost:8000',
        token: ' tok_123 ',
        fetchImpl,
      });

      expect(workspaces).toEqual([
        { id: 'org_1', name: 'Core Team', slug: 'core', logo: null },
        {
          id: 'org_2',
          name: 'Docs',
          slug: 'docs',
          logo: 'https://cdn.example.com/docs.png',
        },
      ]);
    });

    it('handles missing token, network/CORS, auth errors, HTTP errors, GraphQL errors, and invalid data', async () => {
      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: '  ',
        }),
      ).rejects.toThrow('Bearer token is required');

      const failingFetch = jest
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(makeJsonResponse({}, 401))
        .mockResolvedValueOnce(makeJsonResponse({}, 502))
        .mockResolvedValueOnce(
          makeJsonResponse({ errors: [{ message: 'Forbidden' }] }, 200),
        )
        .mockResolvedValueOnce(makeJsonResponse({ data: {} }, 200));

      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: 'tok',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('CORS');
      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: 'tok',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('Session expired');
      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: 'tok',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('HTTP 502');
      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: 'tok',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('Forbidden');
      await expect(
        fetchRemoteWorkspaces({
          graphqlEndpoint: 'http://localhost:8000/graphql',
          token: 'tok',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('invalid workspaces response');
    });
  });

  describe('connectWithApiKey', () => {
    it('validates a Read & Write API key and returns user plus workspaces', async () => {
      const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('https://api.logyxcode.dev/graphql');
        expect(init?.headers).toEqual({
          'Content-Type': 'application/json',
          Authorization: 'Bearer lyx_live_rw_secret',
        });
        expect(String(init?.body)).toContain('ConnectWithApiKey');
        return makeJsonResponse({
          data: {
            me: {
              id: 'u_gh_1',
              email: 'omar@github.test',
              name: 'Omar',
              image: null,
            },
            myOrganizations: [
              { id: 'org_1', name: 'Main WS', slug: 'main-ws', logo: null },
            ],
          },
        });
      });

      const res = await connectWithApiKey({
        serverUrl: 'https://api.logyxcode.dev/',
        apiKey: ' lyx_live_rw_secret ',
        fetchImpl,
      });

      expect(res).toEqual({
        token: 'lyx_live_rw_secret',
        user: {
          id: 'u_gh_1',
          email: 'omar@github.test',
          name: 'Omar',
          image: null,
        },
        serverOrigin: 'https://api.logyxcode.dev',
        graphqlEndpoint: 'https://api.logyxcode.dev/graphql',
        workspaces: [
          { id: 'org_1', name: 'Main WS', slug: 'main-ws', logo: null },
        ],
      });
    });

    it('normalizes leading Bearer prefixes and supports session tokens and API keys in connectWithBearerToken', async () => {
      expect(normalizeBearerToken('  Bearer  abc.def.ghi  ')).toBe('abc.def.ghi');
      expect(normalizeBearerToken('bearer lyx_live_123')).toBe('lyx_live_123');
      expect(normalizeBearerToken('  plain_token  ')).toBe('plain_token');

      const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('https://api.logyxcode.dev/graphql');
        expect(init?.headers).toEqual({
          'Content-Type': 'application/json',
          Authorization: 'Bearer session_tok_999',
        });
        return makeJsonResponse({
          data: {
            me: {
              id: 'u_member_1',
              email: 'crossdragox@gmail.com',
              name: 'CrossDragox',
              image: null,
            },
            myOrganizations: [
              { id: 'org_shared', name: 'Shared WS', slug: 'shared-ws', logo: null },
            ],
          },
        });
      });

      const sessionRes = await connectWithBearerToken({
        serverUrl: 'https://api.logyxcode.dev',
        token: 'Bearer session_tok_999',
        fetchImpl,
      });
      expect(sessionRes).toEqual({
        token: 'session_tok_999',
        user: {
          id: 'u_member_1',
          email: 'crossdragox@gmail.com',
          name: 'CrossDragox',
          image: null,
        },
        serverOrigin: 'https://api.logyxcode.dev',
        graphqlEndpoint: 'https://api.logyxcode.dev/graphql',
        workspaces: [
          { id: 'org_shared', name: 'Shared WS', slug: 'shared-ws', logo: null },
        ],
      });

      await expect(
        connectWithBearerToken({
          serverUrl: 'https://api.logyxcode.dev',
          token: 'Bearer lyx_live_ro_denied',
          fetchImpl,
        }),
      ).rejects.toThrow('read-only key');
    });

    it('rejects empty, read-only, and invalid-prefix keys before issuing network calls', async () => {
      const fetchImpl = jest.fn<typeof fetch>();
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: '   ',
          fetchImpl,
        }),
      ).rejects.toThrow('API key is required');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ro_abc',
          fetchImpl,
        }),
      ).rejects.toThrow('read-only key');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'sk_wrong_prefix',
          fetchImpl,
        }),
      ).rejects.toThrow('start with lyx_live_');
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('surfaces network, 401/403, HTTP, GraphQL, and malformed payload errors', async () => {
      const fetchImpl = jest
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError('network down'))
        .mockResolvedValueOnce(makeJsonResponse({}, 401))
        .mockResolvedValueOnce(makeJsonResponse({}, 500))
        .mockResolvedValueOnce(
          makeJsonResponse({ errors: [{ message: 'Unverified email' }] }, 200),
        )
        .mockResolvedValueOnce(makeJsonResponse({ data: { me: null } }, 200));

      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ok',
          fetchImpl,
        }),
      ).rejects.toThrow('Unable to reach');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ok',
          fetchImpl,
        }),
      ).rejects.toThrow('Invalid or revoked API key');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ok',
          fetchImpl,
        }),
      ).rejects.toThrow('HTTP 500');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ok',
          fetchImpl,
        }),
      ).rejects.toThrow('Unverified email');
      await expect(
        connectWithApiKey({
          serverUrl: 'https://api.logyxcode.dev',
          apiKey: 'lyx_live_ok',
          fetchImpl,
        }),
      ).rejects.toThrow('invalid API key response');
    });
  });

  describe('createTauriFetch', () => {
    it('normalizes headers, preserves set-auth-token, handles 401 pass-through, and supports 204', async () => {
      const invoke = jest
        .fn<
          (cmd: string, args?: Record<string, unknown>) => Promise<unknown>
        >()
        .mockResolvedValueOnce({
          status: 200,
          headers: [
            ['content-type', 'application/json'],
            ['set-auth-token', 'tok_rust'],
          ],
          body: '{"ok":true}',
        })
        .mockResolvedValueOnce({
          status: 401,
          headers: [['content-type', 'application/json']],
          body: '{"error":"unauthorized"}',
        })
        .mockResolvedValueOnce({
          status: 204,
          headers: [],
          body: '',
        });

      const tauriFetch = createTauriFetch(invoke);

      const okRes = await tauriFetch(
        new URL('https://api.logyxcode.dev/graphql'),
        {
          method: 'post',
          headers: new Headers({ Authorization: 'Bearer lyx_live_1' }),
          body: '{"query":"{ me { id } }"}',
        },
      );
      expect(invoke).toHaveBeenCalledWith('net_http_request', {
        url: 'https://api.logyxcode.dev/graphql',
        method: 'POST',
        headers: [['authorization', 'Bearer lyx_live_1']],
        body: '{"query":"{ me { id } }"}',
      });
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('set-auth-token')).toBe('tok_rust');
      expect(await okRes.json()).toEqual({ ok: true });

      const unauthRes = await tauriFetch('https://api.logyxcode.dev/graphql', {
        headers: [['X-Custom', '1']],
      });
      expect(unauthRes.status).toBe(401);
      expect(await unauthRes.json()).toEqual({ error: 'unauthorized' });

      const noContentRes = await tauriFetch('https://api.logyxcode.dev/ping', {
        method: 'DELETE',
        headers: { 'X-Test': 'yes' },
      });
      expect(noContentRes.status).toBe(204);
      expect(await noContentRes.text()).toBe('');

      await expect(
        invokeNetHttpRequest(async () => 'bad', {
          url: 'https://api.logyxcode.dev',
        }),
      ).rejects.toThrow('invalid payload');
      await expect(
        tauriFetch('https://api.logyxcode.dev', {
          method: 'POST',
          body: new Uint8Array([1, 2, 3]),
        }),
      ).rejects.toThrow('string request bodies');
    });
  });

  describe('fetchRemoteWorkspacePlanStatus', () => {
    it('queries workspacePlanStatus and maps Founder Unlimited response', async () => {
      const fetchImpl = jest.fn<typeof fetch>(async (url, init) => {
        expect(url).toBe('https://api.logyxcode.dev/graphql');
        expect(init?.headers).toEqual({
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok_plan',
        });
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          query: string;
          variables: { workspaceId: string };
        };
        expect(body.query).toContain('GetRemoteWorkspacePlanStatus');
        expect(body.variables).toEqual({ workspaceId: 'org_cloud_1' });
        return makeJsonResponse({
          data: {
            workspacePlanStatus: {
              workspaceId: 'org_cloud_1',
              tier: 'PRO',
              isFounderUnlimited: true,
              isTrialActive: false,
              trialDaysRemaining: 0,
              trialEndsAt: null,
              maxProjects: 1_000_000,
              maxDocuments: 1_000_000,
              maxCanvasElements: 1_000_000,
              mcpWriteEnabled: true,
            },
          },
        });
      });

      const plan = await fetchRemoteWorkspacePlanStatus({
        graphqlEndpoint: 'https://api.logyxcode.dev',
        token: ' tok_plan ',
        workspaceId: ' org_cloud_1 ',
        fetchImpl,
      });

      expect(plan).toEqual({
        workspaceId: 'org_cloud_1',
        tier: 'PRO',
        isFounderUnlimited: true,
        isTrialActive: false,
        trialDaysRemaining: 0,
        trialEndsAt: null,
        maxProjects: 1_000_000,
        maxDocuments: 1_000_000,
        maxCanvasElements: 1_000_000,
        mcpWriteEnabled: true,
      });
    });

    it('throws on missing token/workspaceId and HTTP, network, GraphQL, or invalid shape errors', async () => {
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: ' ',
          workspaceId: 'org_1',
        }),
      ).rejects.toThrow('Bearer token is required');
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: ' ',
        }),
      ).rejects.toThrow('Workspace ID is required');

      const failingFetch = jest
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError('offline'))
        .mockResolvedValueOnce(makeJsonResponse({}, 401))
        .mockResolvedValueOnce(makeJsonResponse({}, 503))
        .mockResolvedValueOnce(
          makeJsonResponse({ errors: [{ message: 'Denied' }] }, 200),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ data: { workspacePlanStatus: { tier: 'PRO' } } }, 200),
        );

      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: 'org_1',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('Unable to reach');
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: 'org_1',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('Session expired');
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: 'org_1',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('HTTP 503');
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: 'org_1',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('Denied');
      await expect(
        fetchRemoteWorkspacePlanStatus({
          graphqlEndpoint: 'https://api.logyxcode.dev',
          token: 'tok',
          workspaceId: 'org_1',
          fetchImpl: failingFetch,
        }),
      ).rejects.toThrow('invalid workspace plan response');
    });
  });
});
