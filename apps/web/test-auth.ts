import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';

const authClient = createAuthClient({
  baseURL: 'http://localhost:5000/api/auth',
  plugins: [organizationClient()],
});

console.log(Object.keys(authClient.organization));
