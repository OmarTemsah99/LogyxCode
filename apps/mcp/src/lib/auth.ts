import fetch from 'node-fetch';
import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

const API_BASE_URL =
  process.env.API_URL?.replace('/graphql', '') || 'http://localhost:5000';

export interface SessionInfo {
  user: {
    id: string;
    email: string;
    name?: string | null;
  };
  session: {
    id: string;
    expiresAt: Date;
    token: string;
  };
}

/**
 * Verifies a Bearer token by calling the API's session endpoint.
 * This ensures the token is valid and retrieves the user information.
 */
export async function verifyBearerToken(
  authHeader: string | undefined,
): Promise<SessionInfo | null> {
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7);

  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/get-session`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return null;
    }

    const session = (await response.json()) as SessionInfo;
    return session;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('Auth verification failed:', errorMessage);
    return null;
  }
}

/**
 * Helper to determine which authentication headers to send to the API.
 * Prefers Bearer tokens from the client, falls back to legacy MCP keys.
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
