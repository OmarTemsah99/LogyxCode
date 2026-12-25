import { describe, expect, it, jest } from '@jest/globals';
import {
  fetchRemoteWorkspaces,
  isManagedCloudHost,
  normalizeServerOrigin,
  signInToCloudServer,
} from '../cloud-auth.client.js';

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
});
