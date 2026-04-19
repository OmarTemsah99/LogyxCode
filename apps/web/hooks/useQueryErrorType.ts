import type { GraphQLError } from 'graphql';

export type QueryErrorType = 'unauthorized' | 'network' | 'unknown' | null;

/**
 * useQueryErrorType
 * @description Classifies an Apollo error into actionable categories for the UI.
 *
 * @param {unknown} err - The error object from useQuery.
 * @returns {QueryErrorType} - 'unauthorized', 'network', 'unknown', or null.
 */
export function useQueryErrorType(err: unknown): QueryErrorType {
  if (!err) return null;

  // Type assertion for Apollo's error shape
  const error = err as {
    graphQLErrors?: ReadonlyArray<GraphQLError>;
    networkError?: Error & { statusCode?: number };
    message?: string;
  };

  const isUnauthorized = error.graphQLErrors?.some(
    (ge: GraphQLError) =>
      ge.extensions?.code === 'FORBIDDEN' ||
      ge.extensions?.code === 'UNAUTHORIZED' ||
      ge.message?.toLowerCase().includes('unauthorized') ||
      ge.message?.toLowerCase().includes('not a member') ||
      ge.message?.toLowerCase().includes('forbidden'),
  );

  if (isUnauthorized) return 'unauthorized';

  // Check network error for HTTP 401/403
  if (
    error.networkError &&
    (error.networkError.statusCode === 401 ||
      error.networkError.statusCode === 403)
  ) {
    return 'unauthorized';
  }

  // Fallback to checking the main message
  if (
    error.message?.toLowerCase().includes('unauthorized') ||
    error.message?.toLowerCase().includes('forbidden') ||
    error.message?.toLowerCase().includes('not a member')
  ) {
    return 'unauthorized';
  }

  if (error.networkError) return 'network';
  return 'unknown';
}
