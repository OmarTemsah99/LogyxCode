import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';
import { createHash } from 'crypto';
import { User } from '@prisma/client';
import { prisma } from './prisma.js';

export interface VerifiedToken {
  userId: string;
  user: User;
}

/**
 * Verifies a Bearer token as a raw API Key.
 * Look up the hash in the DB to find the associated user.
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

  const rawKey = effectiveHeader.slice(7);
  const keyHash = createHash('sha256').update(rawKey).digest('hex');

  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: { user: true },
  });

  if (!apiKey) {
    throw new McpError(ErrorCode.InvalidRequest, 'Invalid API key.');
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    throw new McpError(ErrorCode.InvalidRequest, 'API key expired.');
  }

  // Fire-and-forget usage tracking
  void prisma.apiKey.update({
    where: { id: apiKey.id },
    data: { lastUsedAt: new Date() },
  });

  return { userId: apiKey.userId, user: apiKey.user };
}

/**
 * Helper to build Authorization headers for outbound API calls.
 * Extracts the Bearer token from MCP request metadata.
 * Note: The API still expects this same Bearer token if it uses the same auth logic,
 * but here we are just passing it through.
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
