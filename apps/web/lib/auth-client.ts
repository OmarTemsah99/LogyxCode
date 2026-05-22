// auth-client.ts
import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';
import { getApiUrl } from './env';
// Explicitly import types to satisfy TS2742 portability error
import type { PathToObject, AuthQueryAtom } from 'better-auth/client';

export const authClient = createAuthClient({
  baseURL: `${getApiUrl()}/api/auth`,
  fetchOptions: {
    credentials: 'include', // ← critical for cross-origin cookies
  },
  plugins: [organizationClient()],
});

export const { signIn, signUp, signOut, useSession } = authClient;

// Export types to satisfy linter and keep them in scope for TS naming
export type { PathToObject, AuthQueryAtom };
