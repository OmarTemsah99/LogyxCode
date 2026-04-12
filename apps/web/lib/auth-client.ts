// auth-client.ts
import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';
import { getApiUrl } from './env';

export const authClient = createAuthClient({
  baseURL: `${getApiUrl()}/api/auth`,
  fetchOptions: {
    credentials: 'include', // ← critical for cross-origin cookies
  },
  plugins: [organizationClient()],
});

export const { signIn, signUp, signOut, useSession } = authClient;
