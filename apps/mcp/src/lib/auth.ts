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

  const rawKey = effectiveHeader.slice(7);
  const keyHash = createHash('sha256').update(rawKey).digest('hex');

  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    include: { user: true },
  });

  if (!apiKey) {
    console.error(
      `[${timestamp}] [AUTH] Invalid API key hash: ${keyHash.slice(0, 8)}...`,
    );
    throw new McpError(ErrorCode.InvalidRequest, 'Invalid API key.');
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    console.error(
      `[${timestamp}] [AUTH] API key expired for user: ${apiKey.userId}`,
    );
    throw new McpError(ErrorCode.InvalidRequest, 'API key expired.');
  }

  // Fire-and-forget usage tracking with error handling
  prisma.apiKey
    .update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    })
    .catch((err) => {
      console.error(
        `[${new Date().toISOString()}] [AUTH] Failed to update lastUsedAt:`,
        err,
      );
    });

  console.error(
    `[${timestamp}] [AUTH] Verified token for user: ${apiKey.userId}`,
  );
  return { userId: apiKey.userId, user: apiKey.user };
}

export interface RequestContext {
  authHeader?: string;
  _meta?: {
    headers?: Record<string, string>;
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
