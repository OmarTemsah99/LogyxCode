import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { organization, bearer } from 'better-auth/plugins';
import * as dotenv from 'dotenv';
import type { EventBusPort, MailPort } from '@logyx/core';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { ResendMailAdapter } from '@logyx/adapters-infra/mail/resend';
import { sharedEventBus } from '../pubsub.js';
import {
  countOwnedWorkspaces,
  findAuthUser,
  findMemberRole,
  getAuthDatabase,
} from './auth-db.js';
import { logyxOrganizationRoles } from '../organizations/workspace-roles.js';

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

interface InvitationHookData {
  id: string;
  inviterId: string;
  email: string;
  organizationId: string;
  role?: string;
}

interface MemberHookData {
  userId: string;
  role: string;
}

// ---------------------------------------------------------------------------
// Better Auth config
// ---------------------------------------------------------------------------

const isProd = process.env.NODE_ENV === 'production';

export interface CreateAuthOptions {
  readonly mailPort?: MailPort;
  readonly eventBus?: EventBusPort;
}

function createDefaultMailPort(): MailPort {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return new NoopConsoleMailAdapter();
  }
  const from = isProd
    ? process.env.MAIL_FROM?.trim() || 'noreply@logyxcode.dev'
    : 'onboarding@resend.dev';
  return new ResendMailAdapter({
    apiKey,
    from,
    logLinks: !isProd,
  });
}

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

export function createAuth(options: CreateAuthOptions = {}) {
  const mailPort = options.mailPort ?? createDefaultMailPort();
  const eventBus = options.eventBus ?? sharedEventBus;

  return betterAuth({
  // Built-in Kysely path (PG Pool or node:sqlite DatabaseSync). Tables are
  // PascalCase (see prisma8/contract.prisma), so model names are mapped explicitly below.
  database: getAuthDatabase(),

  session: { modelName: 'Session' },
  account: { modelName: 'Account', encryptOAuthTokens: true },
  verification: { modelName: 'Verification' },

  // BETTER_AUTH_SECRET: long random string, never commit to source control
  secret: process.env.BETTER_AUTH_SECRET,

  // BETTER_AUTH_URL must be the live API URL in production:
  //   https://logyxcode-api.onrender.com
  // And http://localhost:5000 in local development.
  baseURL: process.env.BETTER_AUTH_URL,

  trustedOrigins: Array.from(
    new Set(
      [
        process.env.FRONTEND_URL || 'http://localhost:3001',
        'http://localhost:3000',
        'tauri://localhost',
        'http://tauri.localhost',
        'https://tauri.localhost',
        ...(!isProd ? ['http://localhost:3010', 'http://127.0.0.1:3010'] : []),
      ].filter(Boolean) as string[],
    ),
  ),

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

      await mailPort.sendPasswordResetEmail(user.email, resetUrl.toString());
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      // Better Auth may send either /api/auth/verify-email/TOKEN or ?token=TOKEN
      const urlObj = new URL(url);
      const verifyUrl = new URL(`${frontendUrl}/verify-email`);
      urlObj.searchParams.forEach((value, key) => {
        verifyUrl.searchParams.set(key, value);
      });
      if (!verifyUrl.searchParams.has('token')) {
        const pathToken = urlObj.pathname.split('/').pop();
        if (pathToken && pathToken !== 'verify-email') {
          verifyUrl.searchParams.set('token', pathToken);
        }
      }

      await mailPort.sendVerificationEmail(user.email, verifyUrl.toString());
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
    ipAddress: {
      ipAddressHeaders: [
        'cf-connecting-ip',
        'true-client-ip',
        'x-real-ip',
        'x-forwarded-for',
      ],
      trustedProxies: [
        // RFC 1918 / loopback internal load balancers (Render internal hops)
        '10.0.0.0/8',
        '172.16.0.0/12',
        '192.168.0.0/16',
        '127.0.0.0/8',
        '::1/128',
        'fc00::/7',
        // Cloudflare edge proxy ranges (IPv4 + IPv6)
        '173.245.48.0/20',
        '103.21.244.0/22',
        '103.22.200.0/22',
        '103.31.4.0/22',
        '141.101.64.0/18',
        '108.162.192.0/18',
        '190.93.240.0/20',
        '188.114.96.0/20',
        '197.234.240.0/22',
        '198.41.128.0/17',
        '162.158.0.0/15',
        '104.16.0.0/13',
        '104.24.0.0/14',
        '172.64.0.0/13',
        '131.0.72.0/22',
        '2400:cb00::/32',
        '2606:4700::/32',
        '2803:f800::/32',
        '2405:b500::/32',
        '2405:8100::/32',
        '2a06:98c0::/29',
        '2c0f:f248::/32',
      ],
    },
  },

  plugins: [
    // Better Auth 1.7.x upstream typing for DefaultOrganizationPlugin has a known
    // variance incompatibility with BetterAuthPlugin['endpoints'] under TypeScript strict mode.
    organization({
      roles: logyxOrganizationRoles,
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
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: true,
    },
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
          if (invitation.role === 'owner') {
            const inviterRole = await findMemberRole(
              invitation.organizationId,
              invitation.inviterId,
            );
            if (inviterRole !== 'owner') {
              throw new Error(
                'ONLY_OWNERS_CAN_INVITE_OWNERS: Only workspace owners can grant the owner role',
              );
            }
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
            await eventBus.publish('onNotification', {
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
}

export const auth = createAuth();
