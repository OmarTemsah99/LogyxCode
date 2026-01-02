import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from './generated/prisma/client';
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
      throw new Error('DATABASE_URL environment variable is not defined');
    }

    console.log(
      '📌 DATABASE_URL exists:',
      databaseUrl.substring(0, 20) + '...',
    );

    // Parse the DATABASE_URL to extract connection details
    const dbUrl = new URL(databaseUrl);

    const pool = new Pool({
      user: dbUrl.username,
      password: dbUrl.password,
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port),
      database: dbUrl.pathname.slice(1), // Remove leading '/'
      ssl: process.env.DATABASE_SSL === 'true',
      max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    const adapter = new PrismaPg(pool);

    super({
      adapter,
      log: ['query', 'error', 'warn'],
    });

    this.pool = pool;
  }

  async onModuleInit() {
    // Test the pool connection first
    try {
      const client = await this.pool.connect();
      const result = await client.query('SELECT NOW()');
      console.log('✅ Pool connection test:', result.rows[0]);
      client.release();
    } catch (error) {
      console.error('❌ Pool connection failed:', error);
    }

    // Then connect Prisma
    try {
      await this.$connect();
      console.log('✅ Prisma connected successfully');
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
