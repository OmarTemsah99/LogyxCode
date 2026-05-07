/**
 * Seed script to register the LogyxCode CLI as a public OAuth 2.1 client.
 * Uses Prisma directly to bypass API authorization checks.
 */
import dotenv from 'dotenv';
import path from 'path';

// Load env BEFORE importing prisma
dotenv.config({ path: path.join(process.cwd(), 'apps/api/.env') });

async function run() {
  const { prisma } = await import('../lib/prisma.js');

  console.log('Seeding LogyxCode CLI OAuth client...');

  try {
    const client = await prisma.oauthClient.upsert({
      where: { clientId: 'logyxcode-cli' },
      update: {
        redirectUris: ['http://localhost:9876/callback'],
        grantTypes: ['authorization_code', 'refresh_token'],
        responseTypes: ['code'],
        scopes: ['openid', 'mcp:tools', 'offline_access'],
        public: true,
        requirePKCE: true,
        skipConsent: true,
      },
      create: {
        id: 'logyxcode-cli',
        clientId: 'logyxcode-cli',
        clientSecret: null,
        public: true,
        requirePKCE: true,
        redirectUris: ['http://localhost:9876/callback'],
        grantTypes: ['authorization_code', 'refresh_token'],
        responseTypes: ['code'],
        scopes: ['openid', 'mcp:tools', 'offline_access'],
        skipConsent: true,
        tokenEndpointAuthMethod: 'none',
      },
    });

    console.log('Successfully seeded OAuth client:', client.clientId);
  } catch (error) {
    console.error('Error seeding OAuth client:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('Unhandled error during seeding:', err);
  process.exit(1);
});
