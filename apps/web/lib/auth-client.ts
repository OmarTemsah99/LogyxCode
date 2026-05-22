// auth-client.ts
import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';
// Explicitly import types to satisfy TS2742 portability error
import type { PathToObject, AuthQueryAtom } from 'better-auth/client';

export const authClient = createAuthClient({
  baseURL:
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/auth`
      : 'http://localhost:3001/api/auth',
  fetchOptions: {
    credentials: 'include', // ← critical for cross-origin cookies
  },
  plugins: [organizationClient()],
});

export const { signIn, signUp, signOut, useSession } = authClient;

// Export types to satisfy linter and keep them in scope for TS naming
export type { PathToObject, AuthQueryAtom };
