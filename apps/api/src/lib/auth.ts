import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { organization, bearer } from 'better-auth/plugins';
import * as dotenv from 'dotenv';
import { pubSub } from '../pubsub.js';
import { MailService } from '../mail/mail.service.js';
import { countOwnedWorkspaces, findAuthUser, getAuthPool } from './auth-db.js';

dotenv.config();

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error(
    'Configuration Error: BETTER_AUTH_SECRET environment variable is not defined',
  );
}

if (!process.env.BETTER_AUTH_URL) {
  throw new Error(
    'Configuration Error: BETTER_AUTH_URL environment variable is not defined',
  );
}

const authDb = getAuthPool();

interface InvitationHookData {
  id: string;
  inviterId: string;
  email: string;
  organizationId: string;
}

interface MemberHookData {
  userId: string;
  role: string;
}

// ---------------------------------------------------------------------------
// Better Auth config
// ---------------------------------------------------------------------------

const isProd = process.env.NODE_ENV === 'production';
const mailService = new MailService();

const getCookieDomain = () => {
  if (!isProd) return undefined;
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) return undefined;
  try {
    const url = new URL(frontendUrl);
    // Ignore localhost or IP addresses
    if (
      url.hostname === 'localhost' ||
      url.hostname.match(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/)
    ) {
      return undefined;
    }
    // For Vercel preview URLs (e.g. *-username.vercel.app), we should not set the domain to .vercel.app
    // since vercel.app is a public suffix and browsers will block it.
    if (url.hostname.endsWith('.vercel.app')) {
      return undefined; // Let the browser use host-only cookies
    }

    // Otherwise, find the parent domain. For logyxcode.dev, return .logyxcode.dev
    const parts = url.hostname.split('.');
    if (parts.length >= 2) {
      return `.${parts.slice(-2).join('.')}`;
    }
    return `.${url.hostname}`;
  } catch {
    return undefined;
  }
};

export const auth = betterAuth({
  // Built-in Kysely/pg path. Tables are PascalCase (see prisma8/contract.prisma),
  // so model names are mapped explicitly below.
  database: authDb,

  session: { modelName: 'Session' },
  account: { modelName: 'Account', encryptOAuthTokens: true },
  verification: { modelName: 'Verification' },

  // BETTER_AUTH_SECRET: long random string, never commit to source control
  secret: process.env.BETTER_AUTH_SECRET,

  // BETTER_AUTH_URL must be the live API URL in production:
  //   https://logyxcode-api.onrender.com
  // And http://localhost:5000 in local development.
  baseURL: process.env.BETTER_AUTH_URL,

  trustedOrigins: [
    process.env.FRONTEND_URL || 'http://localhost:3001',
    'http://localhost:3000',
  ].filter(Boolean) as string[],

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    sendResetPassword: async ({ user, url }) => {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      // Better Auth sends url as http://server/api/auth/reset-password/TOKEN
      // We want http://frontend/reset-password?token=TOKEN
      const urlObj = new URL(url);
      const token = urlObj.pathname.split('/').pop();
      const resetUrl = new URL(`${frontendUrl}/reset-password`);
      if (token) resetUrl.searchParams.set('token', token);

      // Preserve other query params like callbackURL if they exist
      urlObj.searchParams.forEach((value, key) => {
        resetUrl.searchParams.set(key, value);
      });

      await mailService.sendPasswordResetEmail(user.email, resetUrl.toString());
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      // Better Auth sends url as http://server/api/auth/verify-email/TOKEN
      const urlObj = new URL(url);
      const token = urlObj.pathname.split('/').pop();
      const verifyUrl = new URL(`${frontendUrl}/verify-email`);
      if (token) verifyUrl.searchParams.set('token', token);

      urlObj.searchParams.forEach((value, key) => {
        verifyUrl.searchParams.set(key, value);
      });

      await mailService.sendVerificationEmail(user.email, verifyUrl.toString());
    },
    expiresIn: 3600, // 1 hour
  },

  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  advanced: {
    // Since the frontend and API share the same registrable domain (logyxcode.dev),
    // we can use standard sameSite 'lax' and share the session cookie across subdomains.
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: isProd,
      domain: getCookieDomain(),
    },
  },

  plugins: [
    // Better Auth 1.7.x upstream typing for DefaultOrganizationPlugin has a known
    // variance incompatibility with BetterAuthPlugin['endpoints'] under TypeScript strict mode.
    organization({
      schema: {
        organization: { modelName: 'Organization' },
        member: { modelName: 'Member' },
        invitation: { modelName: 'Invitation' },
      },
    }) as unknown as BetterAuthPlugin,
    bearer(),
  ],

  user: {
    modelName: 'User',
    additionalFields: {
      settings: {
        type: 'string',
        required: false,
        defaultValue: '{}',
        input: true,
      },
    },
  },

  databaseHooks: {
    // @ts-expect-error Better Auth plugin databaseHooks are not strongly typed for organizations yet
    invitation: {
      create: {
        before: async (invitation: InvitationHookData) => {
          const user = await findAuthUser('id', invitation.inviterId);
          if (!user?.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }
        },
        after: async (invitation: InvitationHookData) => {
          let actorName = 'Someone';
          if (invitation.inviterId) {
            const user = await findAuthUser('id', invitation.inviterId);
            actorName = user?.name || user?.email || 'Someone';
          }

          const invitedUser = await findAuthUser('email', invitation.email);
          const userId = invitedUser?.id ?? '';

          if (userId) {
            await pubSub.publish('onNotification', {
              onNotification: {
                id: invitation.id,
                userId,
                actorId: invitation.inviterId,
                actorName,
                type: 'INVITATION',
                message: `invited you to ${invitation.organizationId}`,
                action: 'invited you',
                createdAt: new Date(),
                read: false,
              },
            });
          }
        },
      },
    },
    member: {
      create: {
        before: async (member: MemberHookData) => {
          const user = await findAuthUser('id', member.userId);
          if (!user?.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }

          // Enforce max 2 owned workspaces
          if (member.role === 'owner') {
            const ownedCount = await countOwnedWorkspaces(member.userId);
            if (ownedCount >= 2) {
              throw new Error('MAX_WORKSPACES_REACHED');
            }
          }
        },
      },
    },
  },
});
