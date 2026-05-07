import { verifyAccessToken } from 'better-auth/oauth2';
import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

/**
 * Auth issuer (Better Auth base URL).
 * The JWKS endpoint lives at {AUTH_ISSUER}/jwks.
 */
const AUTH_ISSUER =
  process.env.AUTH_ISSUER ||
  process.env.BETTER_AUTH_URL ||
  'http://localhost:5000';

const API_AUDIENCE =
  process.env.API_AUDIENCE ||
  process.env.BETTER_AUTH_URL ||
  'http://localhost:5000';

export interface VerifiedToken {
  userId: string;
  scopes: string[];
  clientId: string;
}

/**
 * Verifies a JWT access token locally via JWKS.
 *
 * No network call to the auth server per request — the JWKS is cached
 * by the `verifyAccessToken` implementation, making this fast and
 * resistant to DOS against the auth server.
 *
 * @throws McpError if the token is missing, invalid, or lacks required scopes
 */
export async function verifyBearerToken(
  authHeader: string | undefined,
): Promise<VerifiedToken> {
  const effectiveHeader = authHeader || process.env.MCP_TOKEN;

  if (!effectiveHeader?.startsWith('Bearer ')) {
    throw new McpError(
      ErrorCode.InvalidRequest,
      'Authentication required: provide a Bearer token.',
    );
  }

  const token = effectiveHeader.slice(7);

  try {
    const payload = await verifyAccessToken(token, {
      verifyOptions: {
        issuer: AUTH_ISSUER,
        audience: API_AUDIENCE,
      },
      scopes: ['mcp:tools'],
    });

    return {
      userId: payload.sub!,
      scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : [],
      clientId: String(payload.azp ?? ''),
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('JWT verification failed:', errorMessage);
    throw new McpError(
      ErrorCode.InvalidRequest,
      `Authentication failed: ${errorMessage}`,
    );
  }
}

/**
 * Helper to build Authorization headers for outbound API calls.
 * Extracts the Bearer token from MCP request metadata.
 */
export function getHeaders(extra?: {
  _meta?: {
    headers?: Record<string, string>;
  };
}) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const authHeader =
    extra?._meta?.headers?.authorization ||
    extra?._meta?.headers?.Authorization ||
    process.env.MCP_TOKEN;

  if (authHeader?.startsWith('Bearer ')) {
    headers['Authorization'] = authHeader;
  } else {
    throw new McpError(
      ErrorCode.InvalidRequest,
      'Authentication required: Please provide a Bearer token in the request metadata.',
    );
  }

  return headers;
}
