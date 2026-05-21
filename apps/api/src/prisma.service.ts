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
      Logger.error(
        'DATABASE_URL environment variable is not defined',
        'PrismaService',
      );
      throw new Error(
        'Configuration Error: Database connection string is missing',
      );
    }

    Logger.log(
      '📌 DATABASE_URL exists (redacted for security)',
      'PrismaService',
    );

    // Parse the DATABASE_URL to extract connection details
    let dbUrl: URL;
    try {
      dbUrl = new URL(databaseUrl);
    } catch {
      Logger.error(
        'Invalid DATABASE_URL environment variable',
        'PrismaService',
      );
      throw new Error(
        'Configuration Error: Database connection string is malformed',
      );
    }

    // Supabase requires SSL connections
    // SSL is enabled by default. To disable SSL, set DATABASE_SSL=false.
    // Certificate validation (rejectUnauthorized) is enabled by default for security.
    // If using self-signed certificates (common in local Supabase or dev environments),
    // set DATABASE_SSL_REJECT_UNAUTHORIZED=false to disable validation.
    // Plaintext database connections are disallowed in production environments.
    const isProd = process.env.NODE_ENV === 'production';
    const sslEnabled = isProd || process.env.DATABASE_SSL !== 'false';
    const sslConfig = sslEnabled
      ? {
          rejectUnauthorized:
            isProd || process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
        }
      : false;

    const pool = new Pool({
      user: dbUrl.username,
      password: dbUrl.password,
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port || '5432'),
      database: dbUrl.pathname.slice(1), // Remove leading '/'
      ssl: sslConfig,
      max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    const adapter = new PrismaPg(pool);

    super({
      adapter,
      log:
        process.env.NODE_ENV === 'production' ? [] : ['query', 'error', 'warn'],
    });

    this.pool = pool;
  }

  async onModuleInit() {
    // Test the pool connection first
    try {
      const client = await this.pool.connect();
      await client.query('SELECT NOW()');
      Logger.log('✅ Pool connection test success', 'PrismaService');
      client.release();
    } catch (error) {
      Logger.error('❌ Pool connection failed', 'PrismaService');
      throw error;
    }

    // Then connect Prisma
    try {
      await this.$connect();
      Logger.log('✅ Prisma connected successfully', 'PrismaService');
    } catch (error) {
      Logger.error('❌ Prisma connection failed', 'PrismaService');
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}
