import { fetchWithTimeout } from './fetch.js';
import { getHeaders } from './auth.js';
import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';

/**
 * Generic GraphQL response shape.
 */
export interface GraphQLResponse<T = any> {
  data?: T;
  errors?: Array<{ message: string }>;
}

const API_URL = process.env.API_URL || 'http://localhost:5000/graphql';

/**
 * Centralized GraphQL request helper with built-in auth, timeout, and logging.
 */
export async function gqlRequest<T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  extra: any = {},
): Promise<T> {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] [GRAPHQL] Executing query...`);

  try {
    const response = await fetchWithTimeout(API_URL, {
      method: 'POST',
      headers: getHeaders(extra),
      body: JSON.stringify({ query, variables }),
    });

    console.error(
      `[${new Date().toISOString()}] [GRAPHQL] Status: ${response.status}`,
    );

    const text = await response.text();

    // Log raw response if it's an error or not JSON
    if (!response.ok || !text.trim().startsWith('{')) {
      console.error(
        `[${new Date().toISOString()}] [GRAPHQL] Raw Response Body:`,
        text,
      );
    }

    if (!response.ok) {
      throw new McpError(
        ErrorCode.InternalError,
        `API returned status ${response.status}: ${text.slice(0, 200)}`,
      );
    }

    let result: GraphQLResponse<T>;
    try {
      result = JSON.parse(text);
    } catch (e) {
      console.error(
        `[${new Date().toISOString()}] [GRAPHQL] JSON Parse Error:`,
        e,
      );
      throw new McpError(
        ErrorCode.InternalError,
        `Malformed JSON from API: ${text.slice(0, 100)}...`,
      );
    }

    if (result.errors) {
      console.error(
        `[${new Date().toISOString()}] [GRAPHQL] GraphQL Errors:`,
        JSON.stringify(result.errors, null, 2),
      );
      const messages = result.errors.map((e) => e.message).join('; ');
      throw new McpError(
        ErrorCode.InternalError,
        `GraphQL Errors: ${messages}`,
      );
    }

    if (!result.data) {
      console.error(
        `[${new Date().toISOString()}] [GRAPHQL] No data in response`,
      );
      throw new McpError(
        ErrorCode.InternalError,
        'API response missing data field',
      );
    }

    return result.data;
  } catch (error: any) {
    if (error instanceof McpError) throw error;
    console.error(
      `[${new Date().toISOString()}] [GRAPHQL] Request Error: ${error.message}`,
    );
    throw new McpError(
      ErrorCode.InternalError,
      `GraphQL Request Failed: ${error.message}`,
    );
  }
}
