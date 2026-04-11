import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { betterAuth } from 'better-auth';
import { organization } from 'better-auth/plugins';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import * as dotenv from 'dotenv';
import { pubSub } from '../pubsub.js';

dotenv.config();

// Create a singleton Prisma instance for Better Auth
let authPrismaClient: PrismaClient | null = null;

function getAuthPrismaClient() {
  if (authPrismaClient) {
    return authPrismaClient;
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not defined');
  }

  // Parse the DATABASE_URL
  const dbUrl = new URL(databaseUrl);

  // Supabase requires SSL connections
  // SSL is enabled by default. To disable SSL, set DATABASE_SSL=false.
  // Certificate validation (rejectUnauthorized) is enabled by default for security.
  // If using self-signed certificates (common in local Supabase or dev environments),
  // set DATABASE_SSL_REJECT_UNAUTHORIZED=false to disable validation.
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
    port: parseInt(dbUrl.port),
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

export const auth = betterAuth({
  database: prismaAdapter(effectivePrisma, {
    provider: 'postgresql',
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: [
    process.env.FRONTEND_URL || 'http://localhost:3001',
    'http://localhost:3000',
  ].filter(Boolean),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    },
  },
  advanced: {
    useSecureCookies: true, // Required for cross-site cookies (Local -> Live)
  },
  cookie: {
    sameSite: 'none',
    secure: true,
  },
  plugins: [organization()],
  user: {
    additionalFields: {
      settings: {
        type: 'string', // stored as JSON string in Better Auth
        required: false,
        defaultValue: '{}',
        input: true, // allows client-side updates
      },
    },
  },
  databaseHooks: {
    // @ts-expect-error Better Auth plugin databaseHooks are not strongly typed for organizations yet
    invitation: {
      create: {
        after: async (invitation: any) => {
          // Send live notification upon invitation creation
          // We query the inviter to get a nice name if possible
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
