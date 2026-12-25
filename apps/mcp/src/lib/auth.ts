import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';
import { gqlRequest } from './graphql-client.js';

export interface User {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
}

export interface VerifiedToken {
  userId: string;
  user: User;
}

interface CachedToken {
  token: VerifiedToken;
  expiresAt: number;
}

const tokenCache = new Map<string, CachedToken>();
const CACHE_TTL_MS = 60 * 1000; // Cache for 60 seconds

/**
 * Verifies a Bearer token as a raw API Key or Session token.
 * Executes the `me` GraphQL query on the backend to authenticate the token.
 */
export async function verifyBearerToken(
  authHeader: string | undefined,
): Promise<VerifiedToken> {
  const timestamp = new Date().toISOString();
  const effectiveHeader =
    authHeader ||
    (process.argv.includes('--stdio') ? process.env.MCP_TOKEN : undefined);

  if (!effectiveHeader?.startsWith('Bearer ')) {
    console.error(
      `[${timestamp}] [AUTH] Authentication required: provide a Bearer token.`,
    );
    throw new McpError(
      ErrorCode.InvalidRequest,
      'Authentication required: provide a Bearer token.',
    );
  }

  // Check in-memory cache to avoid redundant round-trip GraphQL requests
  const now = Date.now();
  const cached = tokenCache.get(effectiveHeader);
  if (cached && cached.expiresAt > now) {
    console.error(
      `[${timestamp}] [AUTH] Verified token for user: ${cached.token.userId} (CACHED)`,
    );
    return cached.token;
  }

  const query = `
    query GetCurrentUser {
      me {
        id
        name
        email
        image
      }
    }
  `;

  try {
    const data = await gqlRequest<{
      me: {
        id: string;
        name?: string;
        email: string;
        image?: string;
      };
    }>(query, {}, { authHeader: effectiveHeader });

    console.error(
      `[${timestamp}] [AUTH] Verified token for user: ${data.me.id}`,
    );

    const verified: VerifiedToken = {
      userId: data.me.id,
      user: {
        id: data.me.id,
        name: data.me.name || null,
        email: data.me.email,
        image: data.me.image || null,
      },
    };

    tokenCache.set(effectiveHeader, {
      token: verified,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return verified;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[${timestamp}] [AUTH] Token verification failed:`, message);
    throw new McpError(
      ErrorCode.InvalidRequest,
      'Invalid API key or session token.',
    );
  }
}

export interface RequestContext {
  authHeader?: string;
  _meta?: {
    headers?: Record<string, string | undefined>;
  };
}

/**
 * Helper to build Authorization headers for outbound API calls.
 * Prioritizes authHeader injected into the extra context.
 */
export function getHeaders(extra?: RequestContext) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const authHeader =
    extra?.authHeader ||
    extra?._meta?.headers?.authorization ||
    extra?._meta?.headers?.Authorization ||
    (process.argv.includes('--stdio') ? process.env.MCP_TOKEN : undefined);

  if (authHeader?.startsWith('Bearer ')) {
    headers['Authorization'] = authHeader;
    return headers;
  }

  const timestamp = new Date().toISOString();
  console.error(
    `[${timestamp}] [AUTH] Authentication required: No Bearer token found in request context.`,
  );
  throw new McpError(
    ErrorCode.InvalidRequest,
    'Authentication required: Please provide a Bearer token.',
  );
}
