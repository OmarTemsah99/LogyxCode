# Implementation Plan — LogyxCode MCP Auth (Future-Proof Edition)

**Stack:** NestJS API · Separate MCP Server · Better Auth · Prisma · GraphQL  
**Goal:** Replace the deprecated `mcp()` plugin with `oauthProvider` (OAuth 2.1), wire up browser-based login via the device flow CLI, and connect GitHub — all without ever going back to static API keys.

---

## Why `oauthProvider` Instead of `mcp()`

|                     | `mcp()` plugin       | `oauthProvider` plugin                |
| ------------------- | -------------------- | ------------------------------------- |
| Status              | ⚠️ **Deprecated**    | ✅ Actively maintained                |
| Standard            | OIDC (older)         | **OAuth 2.1** (current spec)          |
| MCP support         | Via legacy endpoints | **First-class** (`mcpHandler` helper) |
| JWT tokens          | Optional             | **Default** (JWKS-verifiable)         |
| Token introspection | Manual               | Built-in RFC7662                      |
| Token revocation    | Manual               | Built-in RFC7009                      |
| PKCE                | Optional             | **Required by default** (OAuth 2.1)   |
| Migration path      | Dead-end             | Clear upgrade path                    |

> [!IMPORTANT]
> The `mcp()` plugin is based on the `oidcProvider` plugin, which is also deprecated. Building on it now means a forced migration later. `oauthProvider` is the correct foundation for all new work.

---

## Architecture After This Plan

```
┌─────────────────────────────────────────────────────────────────┐
│                        LogyxCode Stack                          │
│                                                                 │
│  Claude / MCP Client                                            │
│       │ Authorization Code + PKCE                              │
│       ▼                                                         │
│  apps/api (NestJS)                                              │
│  ├── Better Auth + oauthProvider                                │
│  │   ├── POST /oauth2/authorize                                 │
│  │   ├── POST /oauth2/token                                     │
│  │   ├── GET  /oauth2/userinfo                                  │
│  │   ├── POST /oauth2/introspect                                │
│  │   └── POST /oauth2/revoke                                    │
│  ├── GET /.well-known/oauth-authorization-server                │
│  └── GET /.well-known/openid-configuration                      │
│                                                                 │
│  apps/mcp (Separate Process)                                    │
│  ├── oauthProviderResourceClient (token verification via JWKS)  │
│  ├── GET  /.well-known/oauth-protected-resource                 │
│  └── POST /mcp  (MCP tools — guarded by mcpHandler)            │
│                                                                 │
│  apps/cli                                                       │
│  └── npx logyx login  (Device Authorization Flow)              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Step Tracker

| #   | Area | Task                                                                 | Status     |
| --- | ---- | -------------------------------------------------------------------- | ---------- |
| 1   | API  | Install `@better-auth/oauth-provider` & migrate from `mcp()`         | 🔲 Pending |
| 2   | API  | Database migration (new OAuth 2.1 schema)                            | 🔲 Pending |
| 3   | API  | Mount well-known discovery endpoints                                 | 🔲 Pending |
| 4   | API  | Register CLI as a public OAuth client                                | 🔲 Pending |
| 5   | API  | Add GitHub social provider                                           | 🔲 Pending |
| 6   | MCP  | Replace manual token verification with `oauthProviderResourceClient` | 🔲 Pending |
| 7   | MCP  | Mount `/.well-known/oauth-protected-resource`                        | 🔲 Pending |
| 8   | MCP  | Wire `mcpHandler` for tool protection                                | 🔲 Pending |
| 9   | MCP  | Token expiry + auto-refresh handling                                 | 🔲 Pending |
| 10  | CLI  | Build `logyx login` (Device Authorization Flow)                      | 🔲 Pending |
| 11  | CLI  | Build `logyx logout` and `logyx whoami`                              | 🔲 Pending |
| 12  | MCP  | Auto-read token from credentials file                                | 🔲 Pending |
| 13  | QA   | End-to-end verification                                              | 🔲 Pending |

---

## Phase 1 — API: Install & Migrate to `oauthProvider`

### Background Reading

- 📖 [Better Auth — OAuth 2.1 Provider Plugin](https://better-auth.com/docs/plugins/oauth-provider) — The full reference. Read the "MCP" section specifically.
- 📖 [Better Auth — Migrating from MCP Plugin](https://better-auth.com/docs/plugins/oauth-provider#from-mcp-plugin) — Endpoint changes and DB migration steps.
- 📖 [OAuth 2.1 Draft Spec](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1-13) — The underlying standard.

### [ACTION] Install the package

```bash
cd apps/api
pnpm add @better-auth/oauth-provider
```

### [MODIFY] `apps/api/src/lib/auth.ts`

Remove `mcp()`, add `oauthProvider()` with the JWT plugin (required by default):

```ts
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import { oauthProvider } from '@better-auth/oauth-provider';
import { github } from 'better-auth/social-providers'; // Phase 5

export const auth = betterAuth({
  // OAuth 2.1 requires the JWT plugin for JWT-formatted access tokens
  // Must disable the legacy /token path — OAuth equivalent is /oauth2/token
  disabledPaths: ['/token'],

  plugins: [
    // Required: JWT plugin for signing/verifying tokens via JWKS
    jwt(),

    oauthProvider({
      loginPage: '/sign-in',
      consentPage: '/consent',

      // Scopes your MCP server and CLI will use
      scopes: [
        'openid',
        'profile',
        'email',
        'offline_access', // enables refresh tokens
        'mcp:tools', // custom scope for MCP tool access
      ],

      // Access token expiry (1 hour)
      accessTokenExpiresIn: 3600,
      // Refresh token expiry (30 days)
      refreshTokenExpiresIn: 30 * 24 * 60 * 60,

      // Tell the plugin what your API URL is (used as JWT audience)
      validAudiences: [
        process.env.API_URL!, // e.g. https://api.logyx.com
        `${process.env.API_URL}/mcp`, // for MCP-specific tokens
      ],

      // CLI is a first-party app — skip consent for it
      cachedTrustedClients: new Set(['logyx-cli']),

      // Allow MCP clients to dynamically register themselves
      // (Claude Desktop, Cursor, etc. do this automatically)
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
    }),
  ],

  // GitHub social provider (Phase 5)
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      scope: ['user:email', 'repo', 'read:org'],
    },
  },
});
```

> [!NOTE]
> `disabledPaths: ["/token"]` is required per the Better Auth docs when using the JWT plugin with `oauthProvider`. The OAuth 2.1 token endpoint lives at `/oauth2/token` instead.

### Endpoint Changes from `mcp()` → `oauthProvider`

| Old `mcp()` endpoint   | New `oauthProvider` endpoint        |
| ---------------------- | ----------------------------------- |
| `POST /mcp/authorize`  | `POST /oauth2/authorize`            |
| `POST /mcp/token`      | `POST /oauth2/token`                |
| `POST /mcp/register`   | `POST /oauth2/register`             |
| `GET /mcp/get-session` | `POST /oauth2/introspect` (RFC7662) |
| _(none)_               | `POST /oauth2/revoke` (RFC7009)     |
| _(none)_               | `GET /oauth2/userinfo`              |

---

## Phase 2 — API: Database Migration

### Background Reading

- 📖 [Better Auth OAuth Provider — Schema](https://better-auth.com/docs/plugins/oauth-provider#schema)
- 📖 [Better Auth — Migrating DB from mcp/oidc plugin](https://better-auth.com/docs/plugins/oauth-provider#from-mcp-plugin)

### [ACTION] Generate the new schema

```bash
cd apps/api
npx auth generate
```

New tables added:

- `oauthClient` (replaces `oauthApplication`) — registered OAuth clients
- `oauthRefreshToken` — dedicated refresh token table (new)
- `oauthAccessToken` — opaque access tokens (restructured)
- `oauthConsent` — user consent records (carries over)

### [ACTION] Inspect the diff before applying

```bash
npx prisma migrate diff \
  --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma \
  --script
```

**Review for:**

- [ ] `oauthApplication` → `oauthClient` rename (confirm it's a rename, not drop+create)
- [ ] New `oauthRefreshToken` table created
- [ ] `oauthAccessToken` schema changes (new `refreshId` FK, new fields)
- [ ] No unintended `DROP TABLE` on user data tables

### [ACTION] Handle the `oauthAccessToken` → `oauthRefreshToken` split

The old plugin stored refresh tokens as a field on `oauthAccessToken`. The new plugin has a dedicated `oauthRefreshToken` table. Simplest migration per the docs:

```sql
-- Safest option: delete old access tokens, let users re-login
-- (acceptable since you're still building, not in production)
DELETE FROM "oauthAccessToken";
DELETE FROM "oauthApplication"; -- will be replaced by oauthClient
```

If you need to preserve sessions, follow the full migration script in the [Better Auth migration docs](https://better-auth.com/docs/plugins/oauth-provider#from-mcp-plugin).

### [ACTION] Apply the migration

```bash
# Development
npx prisma migrate dev --name migrate_to_oauth_provider

# Production
npx prisma migrate deploy
```

### [ACTION] Hash existing `clientSecret` values

The new plugin stores client secrets as SHA-256 base64url hashes by default. If you have existing clients in `oauthApplication`, run the migration hasher:

```ts
import { createHash } from '@better-auth/utils/hash';
import { base64Url } from '@better-auth/utils/base64';

const hashSecret = async (plain: string) => {
  const hash = await createHash('SHA-256').digest(
    new TextEncoder().encode(plain),
  );
  return base64Url.encode(new Uint8Array(hash), { padding: false });
};
```

---

## Phase 3 — API: Well-Known Discovery Endpoints

### Background Reading

- 📖 [Better Auth — Well-Known Endpoints](https://better-auth.com/docs/plugins/oauth-provider#well-known)
- 📖 [RFC 8414 — OAuth Authorization Server Metadata](https://datatracker.ietf.org/doc/html/rfc8414)
- 📖 [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html)

These are **required** — MCP clients like Claude Desktop discover your auth server through these endpoints. Without them, the OAuth flow cannot start.

### [CREATE] `apps/api/src/well-known/oauth-authorization-server/route.ts`

```ts
import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';
import { auth } from '../../lib/auth';

export const GET = oauthProviderAuthServerMetadata(auth);
```

Mount in NestJS at `/.well-known/oauth-authorization-server`.

### [CREATE] `apps/api/src/well-known/openid-configuration/route.ts`

```ts
import { oauthProviderOpenIdConfigMetadata } from '@better-auth/oauth-provider';
import { auth } from '../../lib/auth';

export const GET = oauthProviderOpenIdConfigMetadata(auth);
```

Mount in NestJS at `/.well-known/openid-configuration`.

### [ACTION] Mount in NestJS

In NestJS, add these as plain HTTP route handlers (bypass the global `AuthGuard` for these):

```ts
// app.module.ts or a dedicated WellKnownModule
@Controller('.well-known')
export class WellKnownController {
  @Get('oauth-authorization-server')
  @Public() // bypass auth guard
  authServerMetadata(@Req() req, @Res() res) {
    return oauthProviderAuthServerMetadata(auth)(req, res);
  }

  @Get('openid-configuration')
  @Public()
  openIdConfig(@Req() req, @Res() res) {
    return oauthProviderOpenIdConfigMetadata(auth)(req, res);
  }
}
```

> [!WARNING]
> If you hit CORS errors during local testing with the MCP Inspector, add these headers temporarily:
> `Access-Control-Allow-Methods: GET` and `Access-Control-Allow-Origin: *`

---

## Phase 4 — API: Register the CLI as a Public OAuth Client

### Background Reading

- 📖 [RFC 7591 — Dynamic Client Registration](https://datatracker.ietf.org/doc/html/rfc7591)
- 📖 [Better Auth — Creating OAuth Clients](https://better-auth.com/docs/plugins/oauth-provider#create-client)
- 📖 [OAuth 2.0 Public Clients explained](https://datatracker.ietf.org/doc/html/rfc6749#section-2.1)

The CLI is a **public client** — it has no secret because it runs on the user's machine and secrets can't be kept safe there. PKCE replaces the client secret for security.

### [CREATE] `apps/api/src/scripts/seed-oauth-clients.ts`

```ts
import { auth } from '../lib/auth';

async function seed() {
  // CLI — public client using Device Flow + PKCE
  await auth.api.adminCreateOAuthClient({
    body: {
      client_name: 'LogyxCode CLI',
      redirect_uris: [
        'http://localhost:9876/callback', // local server for auth code flow
        'urn:ietf:wg:oauth:2.0:oob', // out-of-band for device flow
      ],
      token_endpoint_auth_method: 'none', // public client = no secret
      grant_types: [
        'urn:ietf:params:oauth:grant-type:device_code',
        'authorization_code',
        'refresh_token',
      ],
      scopes: ['openid', 'profile', 'email', 'offline_access', 'mcp:tools'],
      skip_consent: true, // first-party app, no consent screen
    },
  });

  console.log('✓ OAuth clients seeded');
}

seed().catch(console.error);
```

Run once:

```bash
cd apps/api
npx ts-node src/scripts/seed-oauth-clients.ts
```

---

## Phase 5 — API: GitHub Social Provider

### Background Reading

- 📖 [Better Auth — Social Providers](https://www.better-auth.com/docs/authentication/social-providers)
- 📖 [GitHub — Creating an OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)

### [ACTION] Register a GitHub OAuth App

1. Go to [github.com/settings/developers](https://github.com/settings/developers)
2. Click **New OAuth App**
3. Set callback URL: `https://api.logyx.com/api/auth/callback/github`
4. Copy **Client ID** and **Client Secret**

### [ACTION] Add env vars

```bash
# apps/api/.env
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
```

The `socialProviders.github` config is already in the `auth.ts` from Phase 1. No additional changes needed.

### Using the GitHub token in MCP tools

```ts
// In an MCP tool that needs GitHub access
server.tool(
  'list_repos',
  "List user's GitHub repos",
  {},
  async (args, context) => {
    const jwt = context.jwt; // verified by mcpHandler (Phase 8)

    // Fetch the linked GitHub token from the API
    const sessionRes = await fetch(
      `${process.env.API_BASE_URL}/api/auth/session`,
      {
        headers: { Authorization: `Bearer ${context.rawToken}` },
      },
    );
    const session = await sessionRes.json();

    const githubToken = session?.user?.accounts?.find(
      (a: any) => a.provider === 'github',
    )?.accessToken;

    if (!githubToken) {
      return {
        content: [
          {
            type: 'text',
            text: 'GitHub not connected. Visit logyx.com/settings to connect your account.',
          },
        ],
      };
    }

    const reposRes = await fetch('https://api.github.com/user/repos', {
      headers: { Authorization: `Bearer ${githubToken}` },
    });

    return {
      content: [{ type: 'text', text: JSON.stringify(await reposRes.json()) }],
    };
  },
);
```

---

## Phase 6 — MCP Server: Replace Manual Token Verification

### Background Reading

- 📖 [Better Auth — Resource Client](https://better-auth.com/docs/plugins/oauth-provider#resource-client)
- 📖 [Better Auth — Token Verification](https://better-auth.com/docs/plugins/oauth-provider#verification)
- 📖 [JWT Verification best practices](https://better-auth.com/docs/plugins/oauth-provider#jwt-verification)

Previously the plan used a manual `fetch /auth/session` approach. The `oauthProvider` gives you a proper resource client that verifies JWT tokens locally via JWKS — **no network call needed per request.**

### [ACTION] Install in MCP server

```bash
cd apps/mcp
pnpm add @better-auth/oauth-provider better-auth
```

### [CREATE] `apps/mcp/src/server-client.ts`

```ts
import { createAuthClient } from 'better-auth/client';
import { oauthProviderResourceClient } from '@better-auth/oauth-provider/resource-client';

export const serverClient = createAuthClient({
  plugins: [
    oauthProviderResourceClient(), // no auth instance needed — remote verification
  ],
});
```

### [CREATE] `apps/mcp/src/auth.ts`

```ts
import { verifyAccessToken } from 'better-auth/oauth2';
import { readCredentials, writeCredentials } from './credentials';

const AUTH_ISSUER = process.env.AUTH_ISSUER!; // e.g. https://api.logyx.com/api/auth
const API_AUDIENCE = process.env.API_AUDIENCE!; // e.g. https://api.logyx.com

export interface VerifiedToken {
  userId: string;
  scopes: string[];
  clientId: string;
}

/**
 * Verifies a JWT access token locally via JWKS.
 * No network call to the auth server per request — fast and DOS-resistant.
 */
export async function verifyToken(rawToken: string): Promise<VerifiedToken> {
  const payload = await verifyAccessToken(rawToken, {
    verifyOptions: {
      issuer: AUTH_ISSUER,
      audience: API_AUDIENCE,
    },
    scopes: ['mcp:tools'],
  });

  return {
    userId: payload.sub!,
    scopes: payload.scope?.split(' ') ?? [],
    clientId: payload.azp as string,
  };
}

/**
 * Gets a valid token — checks env var override first, then credentials file,
 * then silently refreshes if expired.
 */
export async function getValidToken(): Promise<string> {
  // Priority 1: CI/CD or manual override
  if (process.env.MCP_TOKEN) return process.env.MCP_TOKEN;

  const creds = await readCredentials();
  if (!creds?.accessToken) {
    throw new Error('Not authenticated. Run: npx logyx login');
  }

  const isExpired = creds.expiresAt && Date.now() > creds.expiresAt - 60_000;

  if (isExpired && creds.refreshToken) {
    return await refreshAccessToken(creds.refreshToken);
  }

  if (isExpired) {
    throw new Error('Session expired. Run: npx logyx login');
  }

  return creds.accessToken;
}

async function refreshAccessToken(refreshToken: string): Promise<string> {
  const response = await fetch(`${AUTH_ISSUER}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: 'logyx-cli',
    }),
  });

  if (!response.ok) {
    throw new Error('Session expired. Run: npx logyx login');
  }

  const data = await response.json();
  await writeCredentials({
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000,
  });

  return data.access_token;
}
```

---

## Phase 7 — MCP Server: Protected Resource Metadata Endpoint

This endpoint tells MCP clients where to get tokens. It's **required by the MCP spec**.

### [CREATE] `apps/mcp/src/well-known.ts`

```ts
import { serverClient } from './server-client';

export async function handleProtectedResourceMetadata(): Promise<Response> {
  const metadata = await serverClient.getProtectedResourceMetadata({
    resource: process.env.MCP_SERVER_URL!, // e.g. https://mcp.logyx.com
    authorization_servers: [process.env.AUTH_ISSUER!], // e.g. https://api.logyx.com/api/auth
  });

  return new Response(JSON.stringify(metadata), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=15, stale-while-revalidate=15',
    },
  });
}
```

Mount this at `GET /.well-known/oauth-protected-resource` on your MCP server's HTTP layer.

---

## Phase 8 — MCP Server: Wire `mcpHandler` for Tool Protection

### Background Reading

- 📖 [Better Auth — mcpHandler helper](https://better-auth.com/docs/plugins/oauth-provider#handle-mcp-errors-for-your-api)
- 📖 [MCP Authorization Spec](https://spec.modelcontextprotocol.io/specification/architecture/authentication/)
- 📖 [Official MCP SDK — StreamableHTTP Transport](https://github.com/modelcontextprotocol/typescript-sdk)

### [MODIFY] `apps/mcp/src/index.ts`

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { mcpHandler } from '@better-auth/oauth-provider';
import { z } from 'zod';

const mcpServer = new McpServer({ name: 'logyx-mcp', version: '1.0.0' });

// Register tools — jwt is pre-verified by mcpHandler before any tool runs
mcpServer.tool(
  'get_projects',
  'List all projects for the authenticated user',
  {},
  async (args, context) => {
    const userId = context.jwt?.sub;

    const data = await gqlClient.request(GET_PROJECTS_QUERY, { userId });
    return { content: [{ type: 'text', text: JSON.stringify(data.projects) }] };
  },
);

// mcpHandler wraps your MCP routes with JWT verification
// Tokens are verified locally via JWKS — no auth server round-trip
const handler = mcpHandler(
  {
    jwksUrl: `${process.env.AUTH_ISSUER}/jwks`,
    verifyOptions: {
      issuer: process.env.AUTH_ISSUER!,
      audience: process.env.MCP_SERVER_URL!,
    },
  },
  (req, jwt) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => crypto.randomUUID(),
    });
    mcpServer.connect(transport);
    return transport.handleRequest(req);
  },
);

export { handler as GET, handler as POST, handler as DELETE };
```

### Error response matrix

| Condition                    | HTTP | Result                                    |
| ---------------------------- | ---- | ----------------------------------------- |
| No `Authorization` header    | 401  | `WWW-Authenticate: Bearer` header + error |
| Malformed/expired JWT        | 401  | Standard OAuth error response             |
| Valid JWT, wrong scope       | 403  | Scope error                               |
| Auth server JWKS unreachable | 500  | Internal error (JWKS is cached, so rare)  |
| Tool runtime error           | 200  | MCP error response in JSON-RPC body       |

---

## Phase 9 — MCP Server: Credentials File

Shared between the CLI and MCP server so `npx logyx login` just works.

### [CREATE] `packages/auth-utils/src/credentials.ts`

> [!TIP]
> Extract this into a shared `packages/auth-utils` workspace package so both `apps/cli` and `apps/mcp` import from the same place.

```ts
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

const CONFIG_DIR = join(homedir(), '.logyx');
const CREDENTIALS_FILE = join(CONFIG_DIR, 'credentials.json');

export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // unix ms
}

export async function readCredentials(): Promise<TokenSet | null> {
  try {
    const raw = await readFile(CREDENTIALS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function writeCredentials(creds: TokenSet): Promise<void> {
  await mkdir(CONFIG_DIR, { recursive: true });
  await writeFile(CREDENTIALS_FILE, JSON.stringify(creds, null, 2), {
    mode: 0o600, // owner-only, like SSH keys
  });
}

export async function clearCredentials(): Promise<void> {
  await writeFile(CREDENTIALS_FILE, '{}').catch(() => {});
}
```

---

## Phase 10 — CLI: `logyx login` (Device Authorization Flow)

### Background Reading

- 📖 [RFC 8628 — OAuth 2.0 Device Authorization Grant](https://datatracker.ietf.org/doc/html/rfc8628) — Sections 3.1–3.5 are the essential parts.
- 📖 [Supabase CLI login source](https://github.com/supabase/cli/blob/develop/internal/login/login.go) — Real-world reference implementation.
- 📖 [GitHub CLI auth flow source](https://github.com/cli/cli/blob/trunk/internal/authflow/flow.go) — Another reference.

### [ACTION] Setup

```bash
cd apps/cli
pnpm add open ora chalk
pnpm add -D @types/node typescript
```

### [CREATE] `apps/cli/src/commands/login.ts`

```ts
import open from 'open';
import ora from 'ora';
import chalk from 'chalk';
import { writeCredentials } from '@logyx/auth-utils'; // shared package

const AUTH_BASE = process.env.AUTH_ISSUER ?? 'https://api.logyx.com/api/auth';
const CLIENT_ID = 'logyx-cli';
const SCOPE = 'openid profile email offline_access mcp:tools';

export async function login() {
  const spinner = ora('Requesting device code...').start();

  // Step 1: Request device code
  const deviceRes = await fetch(`${AUTH_BASE}/oauth2/device_authorization`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPE }),
  });

  if (!deviceRes.ok) {
    spinner.fail('Could not start login. Is the API running?');
    process.exit(1);
  }

  const device = await deviceRes.json();
  // device = { device_code, user_code, verification_uri, expires_in, interval }

  spinner.stop();

  console.log('');
  console.log(chalk.bold('  LogyxCode — Login'));
  console.log('');
  console.log(`  Your confirmation code: ${chalk.cyan.bold(device.user_code)}`);
  console.log(`  Open: ${chalk.underline(device.verification_uri)}`);
  console.log('');

  // Try to auto-open the browser
  await open(device.verification_uri).catch(() => {});

  // Step 2: Poll until login completes
  const pollSpinner = ora('Waiting for login in browser...').start();
  const token = await pollForToken(device.device_code, device.interval ?? 5);
  pollSpinner.succeed('Authenticated!');

  // Step 3: Save to ~/.logyx/credentials.json
  await writeCredentials({
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + token.expires_in * 1000,
  });

  console.log(chalk.green('\n  ✓ Logged in successfully.\n'));
}

async function pollForToken(
  deviceCode: string,
  intervalSecs: number,
): Promise<any> {
  while (true) {
    await sleep(intervalSecs * 1000);

    const res = await fetch(`${AUTH_BASE}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: deviceCode,
        client_id: CLIENT_ID,
      }),
    });

    const data = await res.json();

    if (data.access_token) return data;
    if (data.error === 'authorization_pending') continue;
    if (data.error === 'slow_down') {
      await sleep(intervalSecs * 1000);
      continue;
    }
    if (data.error === 'expired_token')
      throw new Error('Login timed out. Run `logyx login` again.');

    throw new Error(`Login failed: ${data.error_description ?? data.error}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
```

---

## Phase 11 — CLI: `logout` and `whoami`

### [CREATE] `apps/cli/src/commands/logout.ts`

```ts
import { clearCredentials } from '@logyx/auth-utils';
import chalk from 'chalk';

export async function logout() {
  await clearCredentials();
  console.log(chalk.green('  ✓ Logged out.\n'));
}
```

### [CREATE] `apps/cli/src/commands/whoami.ts`

```ts
import { readCredentials } from '@logyx/auth-utils';
import chalk from 'chalk';

const AUTH_BASE = process.env.AUTH_ISSUER ?? 'https://api.logyx.com/api/auth';

export async function whoami() {
  const creds = await readCredentials();
  if (!creds?.accessToken) {
    console.log(chalk.red('  Not logged in. Run: npx logyx login\n'));
    return;
  }

  const res = await fetch(`${AUTH_BASE}/oauth2/userinfo`, {
    headers: { Authorization: `Bearer ${creds.accessToken}` },
  });

  if (!res.ok) {
    console.log(chalk.red('  Session expired. Run: npx logyx login\n'));
    return;
  }

  const user = await res.json();
  console.log(chalk.green(`  ✓ Logged in as ${user.email}\n`));
}
```

### [CREATE] `apps/cli/src/index.ts`

```ts
#!/usr/bin/env node
import { login } from './commands/login';
import { logout } from './commands/logout';
import { whoami } from './commands/whoami';

const commands: Record<string, () => Promise<void>> = { login, logout, whoami };
const handler = commands[process.argv[2]];

if (!handler) {
  console.error(`Usage: logyx <login|logout|whoami>`);
  process.exit(1);
}

handler().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
```

---

## Phase 12 — MCP Server: Auto-Read Token from Credentials File

With Phase 9 done, this is a one-liner change in `apps/mcp/src/auth.ts`. The `getValidToken()` function already checks the credentials file as Priority 2. No additional changes needed — it just works once the shared `packages/auth-utils` package is wired up.

**Resulting developer experience:**

```bash
# One-time setup
npx logyx login
# → Browser opens, you log in
# → "✓ Logged in successfully."

# From now on, Claude Code / MCP Inspector just works
# No token copying, no env var setting, no config editing
```

---

## Phase 13 — QA: End-to-End Verification

### Discovery endpoints

```bash
# Auth server metadata
curl https://api.logyx.com/.well-known/oauth-authorization-server | jq .

# MCP protected resource
curl https://mcp.logyx.com/.well-known/oauth-protected-resource | jq .

# JWKS endpoint (used by MCP server to verify tokens locally)
curl https://api.logyx.com/api/auth/jwks | jq .
```

### CLI flow

```bash
npx logyx login
# → Browser opens, log in
# → "✓ Logged in as your@email.com"

npx logyx whoami
# → "✓ Logged in as your@email.com"

npx logyx logout && npx logyx whoami
# → "Not logged in."
```

### End-to-end MCP tool call (after login, no env vars)

```bash
# No MCP_TOKEN, no header — relies purely on ~/.logyx/credentials.json
curl -X POST https://mcp.logyx.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_projects","arguments":{}},"id":1}'
# Expected: project data
```

### Token expiry test

```bash
# Manually set expiresAt to a past timestamp in ~/.logyx/credentials.json
# Then call an MCP tool — it should silently refresh and succeed
```

### Security checks

- [ ] Request with no token → 401 with `WWW-Authenticate: Bearer` header
- [ ] Request with expired token → 401
- [ ] Request with valid token but wrong audience → 401
- [ ] Request with valid token but missing `mcp:tools` scope → 403
- [ ] Token revocation via `POST /oauth2/revoke` → subsequent requests rejected
- [ ] GitHub connect flow → `list_repos` MCP tool returns real data
- [ ] Dynamic client registration (simulate Claude Desktop) → client created, flow completes

---

## Reference Links

| Topic                                   | Link                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| Better Auth — OAuth 2.1 Provider        | https://better-auth.com/docs/plugins/oauth-provider                                  |
| Better Auth — Migrating from mcp()      | https://better-auth.com/docs/plugins/oauth-provider#from-mcp-plugin                  |
| Better Auth — Social Providers          | https://www.better-auth.com/docs/authentication/social-providers                     |
| RFC 8628 — Device Authorization Grant   | https://datatracker.ietf.org/doc/html/rfc8628                                        |
| RFC 6749 — OAuth 2.0 Core               | https://datatracker.ietf.org/doc/html/rfc6749                                        |
| RFC 7591 — Dynamic Client Registration  | https://datatracker.ietf.org/doc/html/rfc7591                                        |
| RFC 7662 — Token Introspection          | https://datatracker.ietf.org/doc/html/rfc7662                                        |
| RFC 7009 — Token Revocation             | https://datatracker.ietf.org/doc/html/rfc7009                                        |
| OAuth 2.1 Draft Spec                    | https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1-13                       |
| MCP Authorization Spec                  | https://spec.modelcontextprotocol.io/specification/architecture/authentication/      |
| GitHub — Creating OAuth Apps            | https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app |
| Supabase CLI login source (reference)   | https://github.com/supabase/cli/blob/develop/internal/login/login.go                 |
| GitHub CLI auth flow source (reference) | https://github.com/cli/cli/blob/trunk/internal/authflow/flow.go                      |
| `open` npm — opens browser from Node    | https://www.npmjs.com/package/open                                                   |
| `ora` npm — terminal spinners           | https://www.npmjs.com/package/ora                                                    |

---

## Rollback Plan

Every phase is additive until the final `mcp()` removal. If something goes wrong:

- **Phases 1–3**: `oauthProvider` config can be reverted in `auth.ts`, old `mcp()` config restored
- **Phase 2 DB**: Restore from backup taken before migration; old tables are preserved until explicitly dropped
- **Phases 6–8**: MCP server still accepts `MCP_TOKEN` env var as fallback — no client-side breakage
- **CLI phases**: Purely additive — no existing workflow is removed

The only hard cutover is removing the `mcp()` import from `auth.ts` in Phase 1. Keep a git branch with the old config until Phase 13 is fully signed off.
