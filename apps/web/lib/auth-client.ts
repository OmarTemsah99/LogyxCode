import { auth } from './../../api/src/lib/auth';
import { createAuthClient } from 'better-auth/react';
import {
  organizationClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';
import { getApiUrl } from './env';

export const authClient = createAuthClient({
  baseURL: `${getApiUrl()}/api/auth`,
  plugins: [organizationClient(), inferAdditionalFields<typeof auth>()],
});

export const { signIn, signUp, signOut, useSession } = authClient;
