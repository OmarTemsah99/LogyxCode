import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private pool: Pool;

  constructor() {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      Logger.error('DATABASE_URL environment variable is not defined');
    }

    Logger.log('📌 DATABASE_URL exists:', databaseUrl.substring(0, 20) + '...');

    // Parse the DATABASE_URL to extract connection details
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
      database: dbUrl.pathname.slice(1), // Remove leading '/'
      ssl: sslConfig,
      max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    const adapter = new PrismaPg(pool);

    super({
      adapter,
      log: process.env.NODE_ENV === 'production' ? [] : ['query', 'error', 'warn'],
    });

    this.pool = pool;
  }

  async onModuleInit() {
    // Test the pool connection first
    try {
      const client = await this.pool.connect();
      const result = await client.query('SELECT NOW()');
      Logger.log('✅ Pool connection test:', result.rows[0]);
      client.release();
    } catch (error) {
      console.error('❌ Pool connection failed:', error);
    }

    // Then connect Prisma
    try {
      await this.$connect();
      Logger.log('✅ Prisma connected successfully');
    } catch (error) {
      console.error('❌ Prisma connection failed:', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}
