import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { betterAuth } from 'better-auth';
import { organization } from 'better-auth/plugins';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import * as dotenv from 'dotenv';
import { pubSub } from '../pubsub.js';
import { Logger } from '@nestjs/common';

dotenv.config();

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
  } catch (error) {
    Logger.error('Invalid DATABASE_URL environment variable', 'AuthLib');
    throw new Error(
      'Configuration Error: Database connection string is malformed',
    );
  }

  // SSL is enabled by default. Set DATABASE_SSL=false to disable.
  // Set DATABASE_SSL_REJECT_UNAUTHORIZED=false for self-signed certs (local dev only).
  const sslEnabled = process.env.DATABASE_SSL !== 'false';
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
  },

  advanced: {
    // Required when the frontend and API are on different domains.
    // Ensures the auth cookies are Secure + SameSite=None so the browser
    // sends them on cross-origin requests.
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      sameSite: 'none',
      secure: true,
    },
  },

  plugins: [organization()],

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
  },
});
