import { auth } from './../../api/src/lib/auth';
import { createAuthClient } from 'better-auth/react';
import {
  organizationClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL}/api/auth`
    : 'http://localhost:5000/api/auth',
  plugins: [organizationClient(), inferAdditionalFields<typeof auth>()],
});

export const { signIn, signUp, signOut, useSession } = authClient;
