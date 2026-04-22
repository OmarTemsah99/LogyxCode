/**
 * Utility to safely get the API URL with proper validation and fallbacks.
 * In production, it requires the NEXT_PUBLIC_API_URL environment variable to be set.
 */
export function getApiUrl(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Critical Error: NEXT_PUBLIC_API_URL is not defined. ' +
          'This environment variable is required in production to connect to the backend API.',
      );
    }
    return 'http://localhost:5000';
  }

  // Remove trailing slashes to prevent double slashes in concatenated URLs
  const cleanUrl = apiUrl.replace(/\/$/, '');

  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
    // Helpful log for hybrid development
    console.log(`[Env] Connecting to API: ${cleanUrl}`);
  }

  return cleanUrl;
}

/**
 * Utility to safely get the GraphQL URL with proper validation and fallbacks.
 * If NEXT_PUBLIC_GRAPHQL_URL is not defined, it falls back to using getApiUrl() + '/graphql'.
 */
export function getGraphqlUrl(): string {
  const graphqlUrl = process.env.NEXT_PUBLIC_GRAPHQL_URL;

  if (!graphqlUrl) {
    return `${getApiUrl()}/graphql`;
  }

  return graphqlUrl;
}
