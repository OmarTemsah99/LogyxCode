import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import type { Auth } from 'better-auth' with { 'resolution-mode': 'import' };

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
  // For Supabase, SSL should be enabled with rejectUnauthorized: false by default
  // to allow self-signed certificates (common with Supabase)
  // Set DATABASE_SSL_REJECT_UNAUTHORIZED=true to enforce certificate validation
  const sslEnabled = process.env.DATABASE_SSL !== 'false';
  const sslConfig = sslEnabled
    ? {
        rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true',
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

let authInstance: Auth | null = null;

export async function getAuth() {
  if (authInstance) {
    return authInstance;
  }

  const prisma = getAuthPrismaClient();

  // Dynamic import for ES modules
  const { betterAuth } = await import('better-auth');
  const { prismaAdapter } = await import('better-auth/adapters/prisma');

  authInstance = betterAuth({
    database: prismaAdapter(prisma, {
      provider: 'postgresql',
    }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    trustedOrigins: [process.env.FRONTEND_URL || 'http://localhost:3001'],
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      // Add your OAuth providers here if needed
      github: {
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
      },
    },
  });

  return authInstance;
}
