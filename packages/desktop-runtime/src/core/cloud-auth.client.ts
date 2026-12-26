export interface NormalizedServerOrigin {
  readonly origin: string;
  readonly graphqlEndpoint: string;
}

export interface CloudAuthUser {
  readonly id: string;
  readonly name: string | null;
  readonly email: string;
  readonly image: string | null;
}

export interface CloudSignInInput {
  readonly serverUrl: string;
  readonly email: string;
  readonly password: string;
  readonly fetchImpl?: typeof fetch;
}

export interface CloudSignInResult {
  readonly token: string;
  readonly user: CloudAuthUser;
  readonly serverOrigin: string;
  readonly graphqlEndpoint: string;
}

export interface FetchRemoteWorkspacesInput {
  readonly graphqlEndpoint: string;
  readonly token: string;
  readonly fetchImpl?: typeof fetch;
}

export interface RemoteWorkspaceSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly logo: string | null;
}

export interface RemoteWorkspacePlanStatus {
  readonly workspaceId: string;
  readonly tier: string;
  readonly isFounderUnlimited: boolean;
  readonly isTrialActive: boolean;
  readonly trialDaysRemaining: number;
  readonly trialEndsAt: string | null;
  readonly maxProjects: number;
  readonly maxDocuments: number;
  readonly maxCanvasElements: number;
  readonly mcpWriteEnabled: boolean;
}

export interface FetchRemoteWorkspacePlanInput {
  readonly graphqlEndpoint: string;
  readonly token: string;
  readonly workspaceId: string;
  readonly fetchImpl?: typeof fetch;
}

export interface CloudApiKeyConnectInput {
  readonly serverUrl: string;
  readonly apiKey: string;
  readonly fetchImpl?: typeof fetch;
}

export interface CloudBearerTokenConnectInput {
  readonly serverUrl: string;
  readonly token: string;
  readonly fetchImpl?: typeof fetch;
}

export function normalizeBearerToken(raw: string): string {
  return raw.trim().replace(/^Bearer\s+/i, '').trim();
}

export interface CloudApiKeyConnectResult {
  readonly token: string;
  readonly user: CloudAuthUser;
  readonly serverOrigin: string;
  readonly graphqlEndpoint: string;
  readonly workspaces: RemoteWorkspaceSummary[];
}

interface RawSignInResponse {
  readonly token?: unknown;
  readonly user?: {
    readonly id?: unknown;
    readonly name?: unknown;
    readonly email?: unknown;
    readonly image?: unknown;
  };
  readonly message?: unknown;
  readonly error?: unknown;
}

interface GraphQLResponseEnvelope<TData> {
  readonly data?: TData | null;
  readonly errors?: ReadonlyArray<{ readonly message?: string }>;
}

const GET_MY_ORGANIZATIONS_QUERY = `
  query GetMyOrganizations {
    myOrganizations {
      id
      name
      slug
      logo
    }
  }
`;

const CONNECT_WITH_API_KEY_QUERY = `
  query ConnectWithApiKey {
    me {
      id
      email
      name
      image
    }
    myOrganizations {
      id
      name
      slug
      logo
    }
  }
`;

const GET_REMOTE_WORKSPACE_PLAN_STATUS_QUERY = `
  query GetRemoteWorkspacePlanStatus($workspaceId: String!) {
    workspacePlanStatus(workspaceId: $workspaceId) {
      workspaceId
      tier
      isFounderUnlimited
      isTrialActive
      trialDaysRemaining
      trialEndsAt
      maxProjects
      maxDocuments
      maxCanvasElements
      mcpWriteEnabled
    }
  }
`;

const MANAGED_CLOUD_HOSTS = new Set([
  'logyxcode.dev',
  'logyxcode-api.onrender.com',
]);

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
  return fetchImpl ?? globalThis.fetch.bind(globalThis);
}

export function normalizeServerOrigin(input: string): NormalizedServerOrigin {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Server URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'Invalid server URL. Enter a full http:// or https:// address.',
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      'Invalid server URL protocol. Only http:// and https:// are supported.',
    );
  }

  const basePath = parsed.pathname
    .replace(/\/+$/, '')
    .replace(/\/graphql$/i, '');
  const origin = `${parsed.origin}${basePath}`;

  return {
    origin,
    graphqlEndpoint: `${origin}/graphql`,
  };
}

export function isManagedCloudHost(
  serverUrl: string | null | undefined,
): boolean {
  if (!serverUrl || serverUrl.trim().length === 0) {
    return false;
  }
  try {
    const hostname = new URL(serverUrl.trim()).hostname.toLowerCase();
    return (
      MANAGED_CLOUD_HOSTS.has(hostname) || hostname.endsWith('.logyxcode.dev')
    );
  } catch {
    return false;
  }
}

async function readJsonSafely(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function extractErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const rec = body as RawSignInResponse;
  if (typeof rec.message === 'string' && rec.message.trim().length > 0) {
    return rec.message.trim();
  }
  if (typeof rec.error === 'string' && rec.error.trim().length > 0) {
    return rec.error.trim();
  }
  return null;
}

function buildSignInHttpError(status: number, body: unknown): Error {
  const serverMessage = extractErrorMessage(body);
  if (status === 401) {
    return new Error(serverMessage ?? 'Invalid email or password.');
  }
  if (status === 403) {
    return new Error(serverMessage ?? 'Access denied by the server.');
  }
  return new Error(serverMessage ?? `Sign-in failed with HTTP ${status}.`);
}

function extractBearerToken(response: Response, body: unknown): string {
  const headerToken = response.headers.get('set-auth-token')?.trim();
  if (headerToken) {
    return headerToken;
  }
  if (body && typeof body === 'object') {
    const rawToken = (body as RawSignInResponse).token;
    if (typeof rawToken === 'string' && rawToken.trim().length > 0) {
      return rawToken.trim();
    }
  }
  throw new Error(
    'Sign-in succeeded, but no bearer token was returned (missing set-auth-token header). Ensure CORS exposes set-auth-token and the Better Auth bearer plugin is enabled.',
  );
}

function extractUser(body: unknown, fallbackEmail: string): CloudAuthUser {
  const rawUser =
    body && typeof body === 'object'
      ? (body as RawSignInResponse).user
      : undefined;
  return {
    id: typeof rawUser?.id === 'string' ? rawUser.id : '',
    name: typeof rawUser?.name === 'string' ? rawUser.name : null,
    email:
      typeof rawUser?.email === 'string' && rawUser.email.trim().length > 0
        ? rawUser.email.trim()
        : fallbackEmail,
    image: typeof rawUser?.image === 'string' ? rawUser.image : null,
  };
}

export async function signInToCloudServer(
  input: CloudSignInInput,
): Promise<CloudSignInResult> {
  const { origin, graphqlEndpoint } = normalizeServerOrigin(input.serverUrl);
  const email = input.email.trim();
  if (!email) {
    throw new Error('Email is required.');
  }
  if (!input.password) {
    throw new Error('Password is required.');
  }

  const fetchFn = resolveFetch(input.fetchImpl);
  let response: Response;
  try {
    response = await fetchFn(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: input.password }),
    });
  } catch {
    throw new Error(
      `Unable to reach ${origin}. Check that the server is running and allows desktop CORS origins.`,
    );
  }

  const body = await readJsonSafely(response);
  if (!response.ok) {
    throw buildSignInHttpError(response.status, body);
  }

  const token = extractBearerToken(response, body);
  const user = extractUser(body, email);

  return {
    token,
    user,
    serverOrigin: origin,
    graphqlEndpoint,
  };
}

function toWorkspaceSummary(raw: unknown): RemoteWorkspaceSummary | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== 'string' || rec.id.length === 0) {
    return null;
  }
  return {
    id: rec.id,
    name: typeof rec.name === 'string' ? rec.name : rec.id,
    slug: typeof rec.slug === 'string' ? rec.slug : rec.id,
    logo: typeof rec.logo === 'string' ? rec.logo : null,
  };
}

export async function fetchRemoteWorkspaces(
  input: FetchRemoteWorkspacesInput,
): Promise<RemoteWorkspaceSummary[]> {
  const { graphqlEndpoint } = normalizeServerOrigin(input.graphqlEndpoint);
  const token = normalizeBearerToken(input.token);
  if (!token) {
    throw new Error('Bearer token is required to load workspaces.');
  }

  const fetchFn = resolveFetch(input.fetchImpl);
  let response: Response;
  try {
    response = await fetchFn(graphqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: GET_MY_ORGANIZATIONS_QUERY }),
    });
  } catch {
    throw new Error(
      `Unable to reach ${graphqlEndpoint}. Check that the server is running and allows desktop CORS origins.`,
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Session expired or unauthorized. Please sign in again.',
      );
    }
    throw new Error(
      `Failed to load remote workspaces (HTTP ${response.status}).`,
    );
  }

  const envelope = (await readJsonSafely(
    response,
  )) as GraphQLResponseEnvelope<{ myOrganizations?: unknown[] }> | null;
  if (envelope?.errors && envelope.errors.length > 0) {
    const messages = envelope.errors
      .map((err) => err.message ?? 'Unknown GraphQL error')
      .join('; ');
    throw new Error(`Failed to load remote workspaces: ${messages}`);
  }
  const items = envelope?.data?.myOrganizations;
  if (!Array.isArray(items)) {
    throw new Error('Remote server returned an invalid workspaces response.');
  }

  return items
    .map(toWorkspaceSummary)
    .filter((item): item is RemoteWorkspaceSummary => item !== null);
}

export async function connectWithBearerToken(
  input: CloudBearerTokenConnectInput,
): Promise<CloudApiKeyConnectResult> {
  const { origin, graphqlEndpoint } = normalizeServerOrigin(input.serverUrl);
  const token = normalizeBearerToken(input.token);
  if (!token) {
    throw new Error('Bearer token is required.');
  }
  if (token.startsWith('lyx_live_ro_')) {
    throw new Error(
      'Sync requires a Read & Write API key (lyx_live_...), not a read-only key (lyx_live_ro_...).',
    );
  }

  const fetchFn = resolveFetch(input.fetchImpl);
  let response: Response;
  try {
    response = await fetchFn(graphqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: CONNECT_WITH_API_KEY_QUERY }),
    });
  } catch {
    throw new Error(
      `Unable to reach ${graphqlEndpoint}. Check that the server is running and accessible.`,
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Invalid, expired, or revoked token. Reconnect your account or generate a new Read & Write token.',
      );
    }
    throw new Error(
      `Failed to connect with bearer token (HTTP ${response.status}).`,
    );
  }

  const envelope = (await readJsonSafely(response)) as GraphQLResponseEnvelope<{
    me?: {
      readonly id?: unknown;
      readonly email?: unknown;
      readonly name?: unknown;
      readonly image?: unknown;
    } | null;
    myOrganizations?: unknown[];
  }> | null;

  if (envelope?.errors && envelope.errors.length > 0) {
    const messages = envelope.errors
      .map((err) => err.message ?? 'Unknown GraphQL error')
      .join('; ');
    throw new Error(`Failed to connect with bearer token: ${messages}`);
  }

  const rawMe = envelope?.data?.me;
  const items = envelope?.data?.myOrganizations;
  if (!rawMe || typeof rawMe.email !== 'string' || !Array.isArray(items)) {
    throw new Error('Remote server returned an invalid token response.');
  }

  const user: CloudAuthUser = {
    id: typeof rawMe.id === 'string' ? rawMe.id : '',
    email: rawMe.email.trim(),
    name: typeof rawMe.name === 'string' ? rawMe.name : null,
    image: typeof rawMe.image === 'string' ? rawMe.image : null,
  };

  const workspaces = items
    .map(toWorkspaceSummary)
    .filter((item): item is RemoteWorkspaceSummary => item !== null);

  return {
    token,
    user,
    serverOrigin: origin,
    graphqlEndpoint,
    workspaces,
  };
}

export async function connectWithApiKey(
  input: CloudApiKeyConnectInput,
): Promise<CloudApiKeyConnectResult> {
  const { origin, graphqlEndpoint } = normalizeServerOrigin(input.serverUrl);
  const apiKey = normalizeBearerToken(input.apiKey);
  if (!apiKey) {
    throw new Error('API key is required.');
  }
  if (apiKey.startsWith('lyx_live_ro_')) {
    throw new Error(
      'Sync requires a Read & Write API key (lyx_live_...), not a read-only key (lyx_live_ro_...).',
    );
  }
  if (!apiKey.startsWith('lyx_live_')) {
    throw new Error(
      'Invalid API key format. LogyxCode API keys start with lyx_live_.',
    );
  }

  const fetchFn = resolveFetch(input.fetchImpl);
  let response: Response;
  try {
    response = await fetchFn(graphqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ query: CONNECT_WITH_API_KEY_QUERY }),
    });
  } catch {
    throw new Error(
      `Unable to reach ${graphqlEndpoint}. Check that the server is running and accessible.`,
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Invalid or revoked API key. Generate a new Read & Write key in Settings → API Keys.',
      );
    }
    throw new Error(
      `Failed to connect with API key (HTTP ${response.status}).`,
    );
  }

  const envelope = (await readJsonSafely(response)) as GraphQLResponseEnvelope<{
    me?: {
      readonly id?: unknown;
      readonly email?: unknown;
      readonly name?: unknown;
      readonly image?: unknown;
    } | null;
    myOrganizations?: unknown[];
  }> | null;

  if (envelope?.errors && envelope.errors.length > 0) {
    const messages = envelope.errors
      .map((err) => err.message ?? 'Unknown GraphQL error')
      .join('; ');
    throw new Error(`Failed to connect with API key: ${messages}`);
  }

  const rawMe = envelope?.data?.me;
  const items = envelope?.data?.myOrganizations;
  if (!rawMe || typeof rawMe.email !== 'string' || !Array.isArray(items)) {
    throw new Error('Remote server returned an invalid API key response.');
  }

  const user: CloudAuthUser = {
    id: typeof rawMe.id === 'string' ? rawMe.id : '',
    email: rawMe.email.trim(),
    name: typeof rawMe.name === 'string' ? rawMe.name : null,
    image: typeof rawMe.image === 'string' ? rawMe.image : null,
  };

  const workspaces = items
    .map(toWorkspaceSummary)
    .filter((item): item is RemoteWorkspaceSummary => item !== null);

  return {
    token: apiKey,
    user,
    serverOrigin: origin,
    graphqlEndpoint,
    workspaces,
  };
}

function toRemoteWorkspacePlanStatus(
  raw: unknown,
): RemoteWorkspacePlanStatus | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.workspaceId !== 'string' ||
    rec.workspaceId.trim().length === 0 ||
    typeof rec.tier !== 'string' ||
    rec.tier.trim().length === 0 ||
    typeof rec.isFounderUnlimited !== 'boolean' ||
    typeof rec.isTrialActive !== 'boolean' ||
    typeof rec.trialDaysRemaining !== 'number' ||
    typeof rec.maxProjects !== 'number' ||
    typeof rec.maxDocuments !== 'number' ||
    typeof rec.maxCanvasElements !== 'number' ||
    typeof rec.mcpWriteEnabled !== 'boolean'
  ) {
    return null;
  }
  return {
    workspaceId: rec.workspaceId,
    tier: rec.tier,
    isFounderUnlimited: rec.isFounderUnlimited,
    isTrialActive: rec.isTrialActive,
    trialDaysRemaining: rec.trialDaysRemaining,
    trialEndsAt:
      typeof rec.trialEndsAt === 'string' ? rec.trialEndsAt : null,
    maxProjects: rec.maxProjects,
    maxDocuments: rec.maxDocuments,
    maxCanvasElements: rec.maxCanvasElements,
    mcpWriteEnabled: rec.mcpWriteEnabled,
  };
}

export async function fetchRemoteWorkspacePlanStatus(
  input: FetchRemoteWorkspacePlanInput,
): Promise<RemoteWorkspacePlanStatus> {
  const { graphqlEndpoint } = normalizeServerOrigin(input.graphqlEndpoint);
  const token = normalizeBearerToken(input.token);
  if (!token) {
    throw new Error('Bearer token is required to load workspace plan.');
  }
  const workspaceId = input.workspaceId.trim();
  if (!workspaceId) {
    throw new Error('Workspace ID is required to load workspace plan.');
  }

  const fetchFn = resolveFetch(input.fetchImpl);
  let response: Response;
  try {
    response = await fetchFn(graphqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query: GET_REMOTE_WORKSPACE_PLAN_STATUS_QUERY,
        variables: { workspaceId },
      }),
    });
  } catch {
    throw new Error(
      `Unable to reach ${graphqlEndpoint}. Check your connection and try again.`,
    );
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Session expired or unauthorized. Please reconnect your account.',
      );
    }
    throw new Error(
      `Failed to load workspace plan (HTTP ${response.status}).`,
    );
  }

  const envelope = (await readJsonSafely(
    response,
  )) as GraphQLResponseEnvelope<{ workspacePlanStatus?: unknown }> | null;
  if (envelope?.errors && envelope.errors.length > 0) {
    const messages = envelope.errors
      .map((err) => err.message ?? 'Unknown GraphQL error')
      .join('; ');
    throw new Error(`Failed to load workspace plan: ${messages}`);
  }

  const parsed = toRemoteWorkspacePlanStatus(
    envelope?.data?.workspacePlanStatus,
  );
  if (!parsed) {
    throw new Error(
      'Remote server returned an invalid workspace plan response.',
    );
  }
  return parsed;
}
