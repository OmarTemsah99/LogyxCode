import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { markdownToBlocks } from '../src/lib/blocknote-utils.js';
import 'dotenv/config';

const { Pool } = pg;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ DATABASE_URL environment variable is missing');
    process.exit(1);
  }

  const dbUrl = new URL(databaseUrl);
  const pool = new Pool({
    user: dbUrl.username,
    password: dbUrl.password,
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    database: dbUrl.pathname.slice(1),
    ssl: process.env.DATABASE_SSL !== 'false' ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : false,
  });

  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  console.log('🔍 Fetching documents with Markdown content...');

  const documents = await prisma.document.findMany({
    where: {
      rawContent: { not: null },
    },
    select: { id: true, rawContent: true, name: true, content: true },
  });

  // Filter in memory to identify broken documents
  const broken = documents.filter(doc => {
    // Check if content is null or an empty array (common for "empty" docs)
    return !doc.content || (Array.isArray(doc.content) && doc.content.length === 0);
  });

  console.log(`Found ${broken.length} documents to repair.`);

  let fixed = 0;
  let failed = 0;

  for (const doc of broken) {
    try {
      console.log(`  Repairing doc "${doc.name}" (${doc.id})...`);
      const blocks = await markdownToBlocks(doc.rawContent!);
      await prisma.document.update({
        where: { id: doc.id },
        data: { content: blocks as unknown as Prisma.InputJsonValue },
      });
      console.log(`  ✅ Fixed doc ${doc.id}`);
      fixed++;
    } catch (err) {
      console.error(`  ❌ Failed doc ${doc.id}:`, err);
      failed++;
    }
  }

  console.log(`\nDone. Fixed: ${fixed}, Failed: ${failed}`);
  
  await prisma.$disconnect();
  await pool.end();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
