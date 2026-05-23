import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { betterAuth } from 'better-auth';
import { organization, bearer } from 'better-auth/plugins';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import * as dotenv from 'dotenv';
import { pubSub } from '../pubsub.js';
import { Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service.js';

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

// ---------------------------------------------------------------------------
// Prisma singleton for Better Auth
// ---------------------------------------------------------------------------

let authPrismaClient: PrismaClient | null = null;

function getAuthPrismaClient() {
  if (authPrismaClient) {
    return authPrismaClient;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    Logger.error('DATABASE_URL environment variable is not defined', 'AuthLib');
    throw new Error(
      'Configuration Error: Database connection string is missing',
    );
  }

  let dbUrl: URL;
  try {
    dbUrl = new URL(databaseUrl);
  } catch {
    Logger.error('Invalid DATABASE_URL environment variable', 'AuthLib');
    throw new Error(
      'Configuration Error: Database connection string is malformed',
    );
  }

  // SSL is enabled by default. Set DATABASE_SSL=false to disable.
  // Set DATABASE_SSL_REJECT_UNAUTHORIZED=false for self-signed certs.
  // Plaintext database connections are disallowed in production environments.
  const isProd = process.env.NODE_ENV === 'production';
  const sslEnabled = isProd || process.env.DATABASE_SSL !== 'false';
  const sslConfig = sslEnabled
    ? {
        rejectUnauthorized:
          process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
      }
    : false;

  const pool = new Pool({
    user: dbUrl.username,
    password: dbUrl.password,
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    database: dbUrl.pathname.slice(1),
    ssl: sslConfig,
    max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  const adapter = new PrismaPg(pool);

  authPrismaClient = new PrismaClient({
    adapter,
    log: ['error', 'warn'],
  });

  return authPrismaClient;
}

const effectivePrisma = getAuthPrismaClient();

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
  database: prismaAdapter(effectivePrisma, {
    provider: 'postgresql',
  }),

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

  account: {
    // Skips the state cookie CSRF check during OAuth callbacks.
    // This is required when frontend and backend are on different domains
    // (e.g. localhost frontend + Render backend, or preview domains)
    // and third-party cookies are blocked by the browser.
    skipStateCookieCheck: true,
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

  plugins: [organization(), bearer()],

  user: {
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
        before: async (invitation: any) => {
          const user = await effectivePrisma.user.findUnique({
            where: { id: invitation.inviterId },
            select: { emailVerified: true },
          });
          if (!user?.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }
        },
        after: async (invitation: any) => {
          let actorName = 'Someone';
          if (invitation.inviterId) {
            const user = await effectivePrisma.user.findUnique({
              where: { id: invitation.inviterId },
              select: { name: true, email: true },
            });
            actorName = user?.name || user?.email || 'Someone';
          }

          let userId = '';
          const invitedUser = await effectivePrisma.user.findUnique({
            where: { email: invitation.email },
            select: { id: true },
          });
          if (invitedUser) {
            userId = invitedUser.id;
          }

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
        before: async (member: any) => {
          const user = await effectivePrisma.user.findUnique({
            where: { id: member.userId },
            select: { emailVerified: true },
          });
          if (!user?.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED');
          }

          // Enforce max 2 owned workspaces
          if (member.role === 'owner') {
            const ownedCount = await effectivePrisma.member.count({
              where: {
                userId: member.userId,
                role: 'owner',
              },
            });
            if (ownedCount >= 2) {
              throw new Error('MAX_WORKSPACES_REACHED');
            }
          }
        },
      },
    },
  },
});
